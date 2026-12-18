import { useEffect, useRef, useState } from "react";
import { useDropOff, cutPrint } from "@/lib/edit/dropOffStore";
import { traceCurve, biggestDrops } from "@/lib/edit/retentionCurve";
import { useEditor } from "@/store/editorStore";
import { layoutClips } from "@/lib/models/timeline";

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  const whole = Math.floor(s);
  const tenths = Math.floor((s - whole) * 10);
  const secStr = whole < 10 ? `0${whole}` : `${whole}`;
  return `${m}:${secStr}.${tenths}`;
}

export function DropOffPanel() {
  const { open, drops, print, hide, keep } = useDropOff();
  const project = useEditor((s) => s.project);

  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [points, setPoints] = useState<{ x: number; y: number }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const drawingRef = useRef(false);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const boxRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const imgRefRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    return () => {
      if (imgUrl) {
        URL.revokeObjectURL(imgUrl);
      }
    };
  }, [imgUrl]);

  useEffect(() => () => useDropOff.getState().hide(), []);

  if (!open || !project) {
    return null;
  }

  const layouts = layoutClips(project.clips);
  const length = layouts.length > 0 ? layouts[layouts.length - 1].end : 0;

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }
    const url = URL.createObjectURL(file);
    setImgUrl(url);
    setPoints(null);
    setError(null);
    setBox(null);
  };

  const getFraction = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const f = getFraction(e);
    startRef.current = f;
    boxRef.current = { x: f.x, y: f.y, w: 0, h: 0 };
    setBox(boxRef.current);
    setPoints(null);
    setError(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawingRef.current || !startRef.current) {
      return;
    }
    const f = getFraction(e);
    const s = startRef.current;
    const x = Math.min(s.x, f.x);
    const y = Math.min(s.y, f.y);
    const w = Math.abs(f.x - s.x);
    const h = Math.abs(f.y - s.y);
    boxRef.current = { x, y, w, h };
    setBox(boxRef.current);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawingRef.current) {
      return;
    }
    drawingRef.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);

    const b = boxRef.current;
    const img = imgRefRef.current;
    if (!b || !img) {
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const dispW = b.w * rect.width;
    const dispH = b.h * rect.height;
    if (dispW < 20 || dispH < 20) {
      setBox(null);
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    ctx.drawImage(img, 0, 0);
    const boxPx = {
      x: b.x * img.naturalWidth,
      y: b.y * img.naturalHeight,
      w: b.w * img.naturalWidth,
      h: b.h * img.naturalHeight,
    };
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const traced = traceCurve(imageData, boxPx);
    setPoints(traced);

    if (traced.length < 0.2 * boxPx.w) {
      setError("No line found in that box. Try again, closer around the graph.");
      return;
    }

    const found = biggestDrops(traced, length);
    if (found.length === 0) {
      setError("No sharp drop: viewers left evenly.");
      keep([], cutPrint(project));
      return;
    }
    keep(found, cutPrint(project));
  };

  const currentPrint = cutPrint(project);
  const printMatches = print === currentPrint;

  return (
    <div
      data-drop-off
      role="dialog"
      aria-label="Viewer drop-off"
      className="fixed right-4 top-20 z-40 w-[440px] max-h-[calc(100vh-6rem)] overflow-y-auto rounded-lg border border-white/20 bg-black/95 p-3 text-[13px] text-white shadow-xl"
    >
      <h2 className="mb-1 font-semibold">Viewer drop-off</h2>
      <p className="mb-2 text-white/70">
        Add a screenshot of the TikTok retention graph for this video as it is now.
      </p>
      <input type="file" accept="image/*" onChange={handleFile} className="mb-2 block" />
      {imgUrl && (
        <div
          className="relative mb-2 select-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
        >
          <img
            ref={(el) => {
              imgRefRef.current = el;
            }}
            src={imgUrl}
            alt="Retention graph"
            draggable={false}
            className="block w-full"
          />
          {box && (
            <div
              className="absolute border-2 border-dashed border-amber-500 pointer-events-none"
              style={{
                left: `${box.x * 100}%`,
                top: `${box.y * 100}%`,
                width: `${box.w * 100}%`,
                height: `${box.h * 100}%`,
              }}
            />
          )}
          {box && points && points.length > 0 && (
            <svg
              className="absolute left-0 top-0 h-full w-full pointer-events-none"
              viewBox="0 0 1 1"
              preserveAspectRatio="none"
            >
              <polyline
                points={points.map((p) => `${box.x + p.x * box.w},${box.y + (1 - p.y) * box.h}`).join(" ")}
                fill="none"
                stroke="#22d3ee"
                strokeWidth={2.5}
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          )}
        </div>
      )}
      {imgUrl && (
        <p className="mb-2 text-white/60">
          Drag a box around the graph only: top at 100%, bottom at 0%, left at the start, right at the end.
        </p>
      )}
      {error && <p className="mb-2 text-red-400">{error}</p>}
      {drops.length > 0 && printMatches && (
        <div className="mb-2">
          <h3 className="mb-1 font-semibold">Where people left</h3>
          <ul>
            {drops.map((d, i) => {
              const overlapping = project.cues.filter(
                (c) => c.end > d.from && c.start < d.to
              );
              return (
                <li key={i} className="mb-2">
                  <div className="flex items-center justify-between">
                    <span>
                      {formatTime(d.from)} – {formatTime(d.to)} · lost {d.lost} points
                    </span>
                    <button
                      type="button"
                      className="rounded bg-white/10 px-2 py-0.5 hover:bg-white/20"
                      onClick={() => useEditor.getState().seek(d.from)}
                    >
                      Go there
                    </button>
                  </div>
                  {overlapping.length > 0 && (
                    <div className="text-white/50">
                      {overlapping.map((c, j) => (
                        <div key={j}>{c.text}</div>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {drops.length > 0 && !printMatches && (
        <p className="mb-2 text-amber-400">
          You&apos;ve changed the video since, so these times no longer match. Post it and add the new graph.
        </p>
      )}
      <button
        type="button"
        className="rounded bg-white/10 px-3 py-1 hover:bg-white/20"
        onClick={hide}
      >
        Close
      </button>
    </div>
  );
}

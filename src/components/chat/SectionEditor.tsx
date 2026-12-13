"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { getPreviewCanvas } from "@/components/CanvasRenderer";
import { previewPiece } from "@/lib/coach/previewPiece";
import { PLAYER } from "@/lib/coach/previewPlayer";
import { Word, Span, textOf, moveStart, moveEnd, stepStart, stepEnd } from "@/lib/coach/editPiece";
import { engine } from "@/lib/playback/engine";

interface Props {
  title: string;
  originalSpan: Span;
  currentSpan: Span;
  lo: number;
  hi: number;
  words: Word[];
  otherSeconds: number;
  min: number;
  max: number;
  onDone: (span: Span) => void;
  onCancel: () => void;
}

function MediaMirror({ width, height, className }: { width: number; height: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d")!;
    let raf = 0;
    const loop = () => {
      const src = getPreviewCanvas();
      if (src && src.width && src.height) {
        const target = canvas.width / canvas.height;
        const source = src.width / src.height;
        let sx = 0;
        let sy = 0;
        let sw = src.width;
        let sh = src.height;
        if (source > target) {
          sw = src.height * target;
          sx = (src.width - sw) / 2;
        } else {
          sh = src.width / target;
          sy = (src.height - sh) / 2;
        }
        ctx.drawImage(src, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [width, height]);
  return <canvas ref={ref} className={className} style={{ width, height }} />;
}

export function SectionEditor({ title, originalSpan, currentSpan, lo, hi, words, otherSeconds, min, max, onDone, onCancel }: Props) {
  const [span, setSpan] = useState<Span>(currentSpan);
  const [playing, setPlaying] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  const viewStart = Math.max(lo, Math.min(originalSpan.start, currentSpan.start) - 10);
  const viewEnd = Math.min(hi, Math.max(originalSpan.end, currentSpan.end) + 10);
  const viewDur = viewEnd - viewStart;

  const stopPreview = () => {
    if (stopRef.current) {
      stopRef.current();
      stopRef.current = null;
    }
    setPlaying(false);
  };

  const close = (fn: () => void) => {
    stopPreview();
    fn();
  };

  const togglePlay = () => {
    if (playing) {
      stopPreview();
    } else {
      const stop = previewPiece(PLAYER, span, () => {
        stopRef.current = null;
        setPlaying(false);
      });
      stopRef.current = stop;
      setPlaying(true);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === "Escape") {
        close(onCancel);
      } else if (e.key === " ") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        const el = document.activeElement as HTMLElement;
        stopPreview();
        if (el?.dataset.handle === "start") {
          setSpan((s) => stepStart(words, s, e.key === "ArrowLeft" ? -1 : 1, viewStart));
        } else if (el?.dataset.handle === "end") {
          setSpan((s) => stepEnd(words, s, e.key === "ArrowLeft" ? -1 : 1, viewEnd));
        }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  useEffect(() => {
    engine.seek(currentSpan.start); // open on the section's first picture
    return () => {
      if (stopRef.current) stopRef.current();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleDrag = (e: React.PointerEvent, isStart: boolean) => {
    e.preventDefault();
    stopPreview();
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const rect = target.parentElement!.getBoundingClientRect();
    const onMove = (ev: PointerEvent) => {
      const x = ev.clientX - rect.left;
      const t = Math.min(viewEnd, Math.max(viewStart, viewStart + (x / rect.width) * viewDur));
      setSpan((s) => {
        const next = isStart ? moveStart(words, s, t, viewStart) : moveEnd(words, s, t, viewEnd);
        if (next !== s) {
          engine.seek(isStart ? next.start : Math.max(0, next.end - 0.1));
        }
        return next;
      });
    };
    const onUp = () => {
      target.releasePointerCapture(e.pointerId);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const len = span.end - span.start;
  const total = otherSeconds + len;
  const shownTotal = Math.round(total); // compared as shown, so "15 s" is never "under 15 s"
  const totalText = shownTotal > max ? `Total ${Math.round(total)} s · over ${max} s` : shownTotal < min ? `Total ${Math.round(total)} s · under ${min} s` : `Total ${Math.round(total)} s`;
  const totalColor = shownTotal > max ? "text-sys-orange" : shownTotal < min ? "text-sys-orange" : "text-label-2";

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-sm" data-testid="section-editor" role="dialog">
      <div className="w-[460px] rounded-xl bg-sys-gray5 p-4 shadow-2xl border border-sys-gray4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-baseline gap-2">
            <h2 className="text-[15px] font-semibold text-white">{title}</h2>
            <span className="text-[13px] text-label-2">{len.toFixed(1)} s</span>
          </div>
          <button type="button" className="p-1 text-label-2 hover:text-white" onClick={() => close(onCancel)} aria-label="Cancel">
            <X size={18} />
          </button>
        </div>

        <div className="mb-3 flex justify-center">
          <MediaMirror width={180} height={320} className="rounded-lg bg-black" />
        </div>

        <div className="mb-3 rounded-lg bg-black/25 p-2.5 text-[13px] text-white" data-testid="section-words">
          {textOf(words, span).replace(/^./, (c) => c.toUpperCase()) || "—"}
        </div>

        <div className="relative h-8 mb-1 bg-sys-gray4 rounded overflow-hidden">
          <div className="absolute inset-y-0 bg-sys-blue/30" style={{ left: `${((span.start - viewStart) / viewDur) * 100}%`, width: `${(len / viewDur) * 100}%` }} />
          {words.filter((w) => w.start >= viewStart && w.end <= viewEnd).map((w, i) => (
            <div key={i} className="absolute top-0 bottom-0 w-[1px] bg-white/20" style={{ left: `${((w.start - viewStart) / viewDur) * 100}%` }} />
          ))}
          <button
            type="button"
            data-testid="handle-start"
            data-handle="start"
            aria-label="Section start"
            className="absolute top-0 bottom-0 w-3 -ml-1.5 cursor-ew-resize bg-sys-blue rounded-sm"
            style={{ left: `${((span.start - viewStart) / viewDur) * 100}%` }}
            onPointerDown={(e) => handleDrag(e, true)}
          />
          <button
            type="button"
            data-testid="handle-end"
            data-handle="end"
            aria-label="Section end"
            className="absolute top-0 bottom-0 w-3 -ml-1.5 cursor-ew-resize bg-sys-blue rounded-sm"
            style={{ left: `${((span.end - viewStart) / viewDur) * 100}%` }}
            onPointerDown={(e) => handleDrag(e, false)}
          />
        </div>
        <div className="flex justify-between text-[11px] text-label-3 mb-3">
          <span>{viewStart.toFixed(1)} s</span>
          <span>{viewEnd.toFixed(1)} s</span>
        </div>

        <div className={`text-[13px] mb-4 ${totalColor}`} data-testid="section-total">
          {totalText}
        </div>

        <div className="flex gap-2">
          <button type="button" className="flex-1 rounded-lg bg-sys-gray4 py-2 text-[13px] text-white hover:bg-sys-gray4/80" onClick={togglePlay}>
            {playing ? "■ Stop" : "▶ Play"}
          </button>
          <button type="button" className="flex-1 rounded-lg bg-sys-gray4 py-2 text-[13px] text-white hover:bg-sys-gray4/80" onClick={() => setSpan({ start: Math.max(lo, originalSpan.start), end: Math.min(hi, originalSpan.end) })}>
            Reset
          </button>
          <button type="button" className="flex-1 rounded-lg bg-sys-blue py-2 text-[13px] font-medium text-white hover:bg-sys-blue/90" onClick={() => close(() => onDone(span))}>
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}


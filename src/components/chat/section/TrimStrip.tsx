"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import { useEditor } from "@/store/editorStore";
import { grabFrames } from "@/lib/coach/grabFrames";
import { getPeaks, type PeaksRecord } from "@/lib/storage/db";
import { layoutClips, locateFrame, toSourceTime } from "@/lib/models/timeline";
import type { Span } from "@/lib/coach/editPiece";
import { splitParts } from "@/lib/coach/spanParts";

interface Props {
  span: Span; viewStart: number; viewEnd: number;
  onDragStart: () => void; onDrag: (edge: "start" | "end", t: number) => void;
  gaps?: { start: number; end: number }[];
  marks?: number[];
  selected?: number | null;
  onScrub?: (t: number) => void;
  onRestore?: (t: number) => void;
  onStep?: (edge: "start" | "end", delta: number) => void;
}

const FRAMES = 10, WAVE_H = 34, HANDLE_W = 20;

export function TrimStrip({ span, viewStart, viewEnd, onDragStart, onDrag, gaps, marks, selected, onScrub, onRestore, onStep }: Props) {
  const project = useEditor((s) => s.project);
  const assetUrls = useEditor((s) => s.assetUrls);
  const currentTime = useEditor((s) => s.currentTime);
  const clips = project?.clips;
  const layouts = useMemo(() => (clips ? layoutClips(clips) : []), [clips]);
  const viewDur = Math.max(0.001, viewEnd - viewStart);
  const pctOf = (t: number) => Math.min(100, Math.max(0, ((t - viewStart) / viewDur) * 100));
  const pctStart = pctOf(span.start);
  const pctEnd = pctOf(span.end);
  const cuts = span.cuts ?? [];
  const split = splitParts(span, marks ?? []);
  const selectedPart = selected != null && selected >= 0 && selected < split.length ? split[selected] : null;

  const trackRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ move: (ev: PointerEvent) => void; up: () => void } | null>(null);
  const frameTimes = useMemo(
    () => Array.from({ length: FRAMES }, (_, i) => viewStart + ((i + 0.5) * viewDur) / FRAMES),
    [viewStart, viewDur],
  );

  const [frames, setFrames] = useState<Record<number, string>>({});
  useEffect(() => {
    if (!project) return;
    const ac = new AbortController();
    grabFrames(project, assetUrls, frameTimes, ac.signal, 160)
      .then((stills) => {
        if (ac.signal.aborted) return;
        const map: Record<number, string> = {};
        for (const st of stills) map[Math.round(st.time * 100)] = st.jpeg;
        setFrames(map);
      })
      .catch(() => {});
    return () => ac.abort();
  }, [project, assetUrls, frameTimes]);

  const assetKey = useMemo(() => {
    const ids = new Set<string>();
    for (const l of layouts) if (l.end > viewStart && l.start < viewEnd && l.clip.hasAudio) ids.add(l.clip.assetId);
    return Array.from(ids).sort().join("|");
  }, [layouts, viewStart, viewEnd]);

  const [peaks, setPeaks] = useState<Record<string, PeaksRecord | undefined>>({});
  useEffect(() => {
    const ids = assetKey ? assetKey.split("|") : [];
    let alive = true;
    Promise.all(ids.map((id) => getPeaks(id).catch(() => undefined))).then((records) => {
      if (!alive) return;
      setPeaks(Object.fromEntries(ids.map((id, i) => [id, records[i]])));
    });
    return () => { alive = false; };
  }, [assetKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cssW = Math.max(1, Math.round(canvas.clientWidth || 480));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(WAVE_H * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, WAVE_H);
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    const mid = WAVE_H / 2;

    // First pass: find the loudest peak in the view
    let maxV = 0;
    for (let x = 0; x < cssW; x++) {
      const t = viewStart + (x / cssW) * viewDur;
      const loc = locateFrame(layouts, t);
      const p = loc ? peaks[loc.primary.clip.assetId] : undefined;
      const i = p ? Math.floor(toSourceTime(loc!.primary, t) * p.perSecond) : -1;
      const v = p && i >= 0 && i < p.peaks.length ? p.peaks[i] : 0;
      if (v > maxV) maxV = v;
    }

    // Second pass: draw bars relative to maxV
    for (let x = 0; x < cssW; x++) {
      const t = viewStart + (x / cssW) * viewDur;
      const loc = locateFrame(layouts, t);
      const p = loc ? peaks[loc.primary.clip.assetId] : undefined;
      const i = p ? Math.floor(toSourceTime(loc!.primary, t) * p.perSecond) : -1;
      const v = p && i >= 0 && i < p.peaks.length ? p.peaks[i] : 0;
      
      let h = 1;
      if (maxV > 0 && v > 0) {
        h = Math.max(1, (v / maxV) * (WAVE_H - 2));
      }
      ctx.fillRect(x, mid - h / 2, 1, h);
    }
  }, [layouts, peaks, viewStart, viewDur]);

  const stopDrag = useCallback(() => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    window.removeEventListener("pointermove", d.move);
    window.removeEventListener("pointerup", d.up);
    window.removeEventListener("pointercancel", d.up);
  }, []);
  useEffect(() => stopDrag, [stopDrag]);

  const handleDrag = (e: ReactPointerEvent<HTMLButtonElement>, edge: "start" | "end") => {
    e.preventDefault();
    e.stopPropagation();
    const track = trackRef.current;
    if (!track) return;
    stopDrag();
    onDragStart();
    const rect = track.getBoundingClientRect();
    const timeAt = (clientX: number) => {
      const frac = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
      return Math.min(viewEnd, Math.max(viewStart, viewStart + frac * viewDur));
    };
    // Move by how far the mouse moves: grabbing a handle off its middle must not shift the edge.
    const grab = span[edge] - timeAt(e.clientX);
    const move = (ev: PointerEvent) => onDrag(edge, Math.min(viewEnd, Math.max(viewStart, timeAt(ev.clientX) + grab)));
    const up = () => stopDrag();
    dragRef.current = { move, up };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const handleStyle = (pct: number): CSSProperties => ({
    left: `clamp(0px, calc(${pct}% - ${HANDLE_W / 2}px), calc(100% - ${HANDLE_W}px))`,
  });
  const handleClass = "absolute top-0 bottom-0 z-20 w-5 cursor-ew-resize touch-none rounded-sm bg-sys-blue hover:bg-sys-blue/90";

  const handleScrub = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!onScrub) return;
    const track = trackRef.current;
    if (!track) return;
    e.preventDefault();
    stopDrag();
    const rect = track.getBoundingClientRect();
    const timeAt = (clientX: number) => {
      const frac = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
      return Math.min(viewEnd, Math.max(viewStart, viewStart + frac * viewDur));
    };
    onScrub(timeAt(e.clientX));
    const move = (ev: PointerEvent) => onScrub(timeAt(ev.clientX));
    const up = () => stopDrag();
    dragRef.current = { move, up };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  return (
    <div data-testid="trim-strip" data-playhead={currentTime.toFixed(2)} className="select-none">
      <div ref={trackRef} className="relative cursor-pointer rounded-md bg-sys-gray4" onPointerDown={handleScrub}>
        <div className="relative h-[56px]">
          <div className="absolute inset-0 flex overflow-hidden rounded-t-md">
            {frameTimes.map((t, i) => {
              const jpeg = frames[Math.round(t * 100)];
              return (
                <div key={i} className="h-full min-w-0 flex-1 overflow-hidden border-r border-black/30 last:border-r-0">
                  {jpeg
                    ? <img src={jpeg} alt="" draggable={false} className="h-full w-full object-cover" />
                    : <div className="h-full w-full bg-sys-gray4" />}
                </div>
              );
            })}
          </div>
        </div>
        <canvas ref={canvasRef} aria-hidden="true" className="block w-full rounded-b-md bg-black/25" style={{ height: WAVE_H }} />
        
        {pctStart > 0 && <div className="pointer-events-none absolute inset-y-0 left-0 rounded-l-md bg-black/60" style={{ width: `${pctStart}%` }} />}
        {pctEnd < 100 && <div className="pointer-events-none absolute inset-y-0 right-0 rounded-r-md bg-black/60" style={{ width: `${100 - pctEnd}%` }} />}
        <div className="pointer-events-none absolute inset-y-0 box-border border-2 border-sys-blue" style={{ left: `${pctStart}%`, width: `${Math.max(0, pctEnd - pctStart)}%` }} />
        {currentTime >= viewStart && currentTime <= viewEnd && (
          <div data-testid="trim-playhead" className="pointer-events-none absolute inset-y-0 z-10 -ml-px w-[2px] bg-white" style={{ left: `${pctOf(currentTime)}%` }} />
        )}
        {gaps?.map((g, i) => {
          const left = pctOf(g.start);
          const right = pctOf(g.end);
          if (right <= left) return null;
          const width = Math.max(2, right - left);
          return (
            <div
              key={`gap-${i}`}
              data-testid="quiet-gap"
              title="Quiet here"
              className="pointer-events-none absolute bg-green-500/30"
              style={{ left: `${left}%`, width: `${width}%`, bottom: 0, height: WAVE_H }}
            />
          );
        })}
        {marks?.map((m, i) => {
          if (m < span.start || m > span.end) return null;
          return (
            <div
              key={`mark-${i}`}
              data-testid="split-mark"
              className="pointer-events-none absolute inset-y-0 w-[2px] bg-yellow-400"
              style={{ left: `${pctOf(m)}%` }}
            />
          );
        })}
        {selectedPart && (
          <div
            data-testid="selected-part"
            className="pointer-events-none absolute inset-y-0 border-[3px] border-yellow-400"
            style={{ left: `${pctOf(selectedPart.start)}%`, width: `${Math.max(0, pctOf(selectedPart.end) - pctOf(selectedPart.start))}%` }}
          />
        )}
        {cuts.map((c, i) => {
          const left = pctOf(c.start);
          const right = pctOf(c.end);
          if (right <= left) return null;
          return (
            <div
              key={`cut-${i}`}
              data-testid="cut-piece"
              className="pointer-events-none absolute inset-y-0"
              style={{
                left: `${left}%`,
                width: `${right - left}%`,
                backgroundImage: "repeating-linear-gradient(45deg, rgba(127,29,29,0.7) 0, rgba(127,29,29,0.7) 4px, rgba(127,29,29,0.3) 4px, rgba(127,29,29,0.3) 8px)",
              }}
            >
              {onRestore && (
                <button
                  type="button"
                  data-testid="cut-restore"
                  className="pointer-events-auto absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded bg-white/90 px-1 text-[10px] text-red-800"
                  onPointerDown={(e) => { e.stopPropagation(); }}
                  onClick={(e) => { e.stopPropagation(); onRestore((c.start + c.end) / 2); }}
                >
                  Put back
                </button>
              )}
            </div>
          );
        })}
        {(["start", "end"] as const).map((edge) => (
          <button
            key={edge}
            type="button"
            data-testid={`handle-${edge}`}
            data-handle={edge}
            aria-label={edge === "start" ? "Section start" : "Section end"}
            className={handleClass}
            style={handleStyle(edge === "start" ? pctStart : pctEnd)}
            onPointerDown={(e) => handleDrag(e, edge)}
          />
        ))}
      </div>
      <div className="mt-0.5 flex items-center justify-between text-[11px] text-label-3">
        <span>{viewStart.toFixed(2)} s</span>
        {onStep ? (
          <>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="start-back"
                title="Start 0.01 s earlier (Shift: 0.1 s)"
                className="rounded-md bg-sys-gray4 px-2.5 py-0.5 text-[13px] text-white hover:bg-sys-gray3"
                onClick={(e) => {
                  const step = e.shiftKey ? 0.1 : 0.01;
                  onStep("start", -step);
                }}
              >
                −
              </button>
              <span data-testid="start-time" className="text-[12px] text-white">starts {span.start.toFixed(2)} s</span>
              <button
                type="button"
                data-testid="start-forward"
                title="Start 0.01 s later (Shift: 0.1 s)"
                className="rounded-md bg-sys-gray4 px-2.5 py-0.5 text-[13px] text-white hover:bg-sys-gray3"
                onClick={(e) => {
                  const step = e.shiftKey ? 0.1 : 0.01;
                  onStep("start", step);
                }}
              >
                +
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="end-back"
                title="End 0.01 s earlier (Shift: 0.1 s)"
                className="rounded-md bg-sys-gray4 px-2.5 py-0.5 text-[13px] text-white hover:bg-sys-gray3"
                onClick={(e) => {
                  const step = e.shiftKey ? 0.1 : 0.01;
                  onStep("end", -step);
                }}
              >
                −
              </button>
              <span data-testid="end-time" className="text-[12px] text-white">ends {span.end.toFixed(2)} s</span>
              <button
                type="button"
                data-testid="end-forward"
                title="End 0.01 s later (Shift: 0.1 s)"
                className="rounded-md bg-sys-gray4 px-2.5 py-0.5 text-[13px] text-white hover:bg-sys-gray3"
                onClick={(e) => {
                  const step = e.shiftKey ? 0.1 : 0.01;
                  onStep("end", step);
                }}
              >
                +
              </button>
            </div>
          </>
        ) : (
          <>
            <span data-testid="start-time" className="text-[12px] text-white">starts {span.start.toFixed(2)} s</span>
            <span data-testid="end-time" className="text-[12px] text-white">ends {span.end.toFixed(2)} s</span>
          </>
        )}
        <span>{viewEnd.toFixed(2)} s</span>
      </div>
    </div>
  );
}

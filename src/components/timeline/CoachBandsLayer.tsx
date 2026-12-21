"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useEditor } from "@/store/editorStore";
import { usePickView, effectivePickView } from "@/lib/coach/pickView";
import {
  useTimelinePick,
  isSessionCurrent,
  type TimelinePickSession,
} from "@/lib/coach/timelinePickStore";
import { useMomentActive } from "./useActiveMoment";
import { clipsKey } from "@/lib/coach/listenVideo";
import { bandPixelRect, dragBandEdge, zoomRangeForBands } from "@/lib/coach/timelineBands";
import { clock } from "@/lib/coach/pickCard";
import type { Span } from "@/lib/coach/editPiece";

export function useActiveCoachBands(): TimelinePickSession | null {
  const project = useEditor((s) => s.project);
  const viewMode = usePickView((s) => s.mode);
  const session = useTimelinePick((s) => s.session);
  const momentActive = useMomentActive();

  if (effectivePickView(viewMode) !== "timeline" || momentActive || !project) {
    return null;
  }
  if (!isSessionCurrent(session, project.id, clipsKey(project))) {
    return null;
  }
  return session;
}

export function CoachBandsBar(props: {
  duration: number;
  viewW: number;
  scrollRef: React.RefObject<HTMLDivElement | null>;
}) {
  const session = useActiveCoachBands();
  const zoom = useEditor((s) => s.timelineZoom);

  if (!session) {
    return null;
  }

  return (
    <div
      data-testid="coach-timeline-bar"
      className="flex h-[32px] shrink-0 items-center gap-1.5 overflow-x-auto whitespace-nowrap border-b border-sys-gray5 bg-black/25 px-3 text-[12px]"
    >
      <span className="shrink-0 font-medium text-label-2">Short video parts:</span>
      {session.bands.map((band) => (
        <button
          type="button"
          key={band.pieceIndex}
          data-testid={`coach-timeline-tag-${band.pos + 1}`}
          onClick={() => {
            useEditor.getState().seek(band.start);
            const el = props.scrollRef.current;
            if (el) {
              el.scrollLeft = Math.max(0, band.start * zoom - props.viewW / 3);
            }
            useTimelinePick.getState().openPiece(band.pieceIndex);
          }}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium hover:brightness-110"
          style={{
            borderColor: band.color,
            backgroundColor: `${band.color}22`,
            color: band.color,
          }}
        >
          <span
            className="inline-block h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: band.color }}
          />
          {band.name} {clock(band.start)}
        </button>
      ))}
      {session.missing.map((m) => (
        <button
          type="button"
          key={m.part}
          data-testid={`coach-timeline-missing-${m.part}`}
          onClick={() => useTimelinePick.getState().openMissing(m.part)}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-dashed border-amber-400/70 bg-amber-500/15 px-2.5 py-0.5 font-medium text-amber-200 hover:bg-amber-500/25"
        >
          + Missing: {m.label}
        </button>
      ))}
      <div className="flex items-center gap-1.5 ml-auto shrink-0">
        {session.canUndo && session.onUndo && (
          <button
            type="button"
            data-testid="coach-timeline-undo"
            onClick={() => session.onUndo?.()}
            className="shrink-0 rounded-md border border-white/25 bg-white/10 px-2 py-0.5 text-[12px] font-medium text-white hover:bg-white/20"
          >
            Undo
          </button>
        )}
        <button
          type="button"
          data-testid="coach-zoom-parts"
          className="shrink-0 rounded-md border border-white/20 px-2 py-0.5 text-[12px] font-medium text-white/90 hover:bg-white/10"
          onClick={() => {
            const fit = zoomRangeForBands(session.bands, props.duration, props.viewW);
            if (!fit) {
              return;
            }
            useEditor.getState().setTimelineZoom(fit.zoom);
            requestAnimationFrame(() => {
              if (props.scrollRef.current) {
                props.scrollRef.current.scrollLeft = fit.scrollLeft;
              }
            });
          }}
        >
          Zoom to parts
        </button>
      </div>
    </div>
  );
}

export function CoachBandsLayer(props: {
  pxPerSec: number;
  top: number;
  height: number;
  scrollRef: React.RefObject<HTMLDivElement | null>;
}) {
  const session = useActiveCoachBands();
  const [draft, setDraft] = useState<Span[] | null>(null);
  const [dragInfo, setDragInfo] = useState<{ index: number; edge: "start" | "end"; time: number } | null>(null);
  const draftRef = useRef<Span[] | null>(null);
  const draggingRef = useRef<{ index: number; edge: "start" | "end" } | null>(null);

  useEffect(() => {
    if (!session?.canUndo || !session.onUndo) {
      return;
    }
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        if (document.querySelector('[role="dialog"], dialog[open]')) {
          return;
        }
        if (e.target instanceof HTMLElement && e.target.matches('input, textarea, select, [contenteditable]')) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        session.onUndo?.();
      }
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [session]);

  if (!session) {
    return null;
  }

  const timeAt = (clientX: number): number => {
    const el = props.scrollRef.current;
    if (!el) {
      return 0;
    }
    const r = el.getBoundingClientRect();
    return (clientX - r.left + el.scrollLeft) / props.pxPerSec;
  };

  const onHandleDown = (e: ReactPointerEvent<HTMLDivElement>, index: number, edge: "start" | "end") => {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const next = dragBandEdge(session.spans, index, edge, timeAt(e.clientX), session.videoSeconds, session.gaps);
    draggingRef.current = { index, edge };
    draftRef.current = next;
    setDraft(next);
    setDragInfo({ index, edge, time: edge === "start" ? next[index].start : next[index].end });
  };

  const onHandleMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) {
      return;
    }
    e.stopPropagation();
    const next = dragBandEdge(session.spans, draggingRef.current.index, draggingRef.current.edge, timeAt(e.clientX), session.videoSeconds, session.gaps);
    draftRef.current = next;
    setDraft(next);
    const t = draggingRef.current.edge === "start" ? next[draggingRef.current.index].start : next[draggingRef.current.index].end;
    setDragInfo({ ...draggingRef.current, time: t });
    useEditor.getState().seek(draggingRef.current.edge === "start" ? t : Math.max(next[draggingRef.current.index].start, t - 0.05));
  };

  const onHandleUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    const committed = draftRef.current;
    const d = draggingRef.current;
    draggingRef.current = null;
    draftRef.current = null;
    setDraft(null);
    setDragInfo(null);
    if (committed && d && JSON.stringify(committed) !== JSON.stringify(session.spans)) {
      session.onDragSpans(committed, d.index);
    }
  };

  const onHandleCancel = () => {
    draggingRef.current = null;
    draftRef.current = null;
    setDraft(null);
    setDragInfo(null);
  };

  const onHandleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>, index: number, edge: "start" | "end", currentTime: number) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      e.stopPropagation();
      const step = e.shiftKey ? 1 : 0.1;
      const delta = e.key === "ArrowLeft" ? -step : step;
      const next = dragBandEdge(session.spans, index, edge, currentTime + delta, session.videoSeconds, []);
      if (JSON.stringify(next) !== JSON.stringify(session.spans)) {
        session.onDragSpans(next, index);
      }
    }
  };

  return (
    <div
      className="pointer-events-none absolute left-0 right-0 z-20"
      style={{ top: props.top, height: props.height }}
      data-testid="coach-timeline-bands"
    >
      {session.bands.map((band) => {
        const span = (draft ?? session.spans)[band.pieceIndex] ?? { start: band.start, end: band.end };
        const { left, width } = bandPixelRect(span, props.pxPerSec);
        return (
          <div
            role="button"
            tabIndex={0}
            key={band.pieceIndex}
            data-testid={`coach-timeline-band-${band.pos + 1}`}
            data-band-name={band.name}
            data-piece-index={band.pieceIndex}
            title={`${band.name} (${clock(band.start)} \u2013 ${clock(band.end)}). Click for details.`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              useTimelinePick.getState().openPiece(band.pieceIndex);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                useTimelinePick.getState().openPiece(band.pieceIndex);
              }
            }}
            className="pointer-events-auto absolute top-0.5 bottom-0.5 flex items-center justify-center overflow-hidden rounded border-x-2 border-y cursor-pointer select-none hover:brightness-110"
            style={{
              left,
              width,
              borderColor: band.color,
              backgroundColor: `${band.color}38`,
            }}
          >
            <span
              className="pointer-events-none absolute inset-x-0 top-0 h-[3px]"
              style={{ backgroundColor: band.color }}
            />
            <div
              role="slider"
              tabIndex={0}
              data-testid={`coach-band-start-${band.pos + 1}`}
              aria-label={`Start of ${band.name}`}
              aria-valuemin={0}
              aria-valuemax={session.videoSeconds}
              aria-valuenow={span.start}
              aria-valuetext={clock(span.start)}
              className="absolute inset-y-0 left-0 z-10 cursor-ew-resize touch-none"
              style={{ width: Math.min(12, Math.max(5, width / 4)), backgroundColor: `${band.color}bb` }}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => onHandleDown(e, band.pieceIndex, "start")}
              onPointerMove={onHandleMove}
              onPointerUp={onHandleUp}
              onPointerCancel={onHandleCancel}
              onKeyDown={(e) => onHandleKeyDown(e, band.pieceIndex, "start", span.start)}
            />
            <div
              role="slider"
              tabIndex={0}
              data-testid={`coach-band-end-${band.pos + 1}`}
              aria-label={`End of ${band.name}`}
              aria-valuemin={0}
              aria-valuemax={session.videoSeconds}
              aria-valuenow={span.end}
              aria-valuetext={clock(span.end)}
              className="absolute inset-y-0 right-0 z-10 cursor-ew-resize touch-none"
              style={{ width: Math.min(12, Math.max(5, width / 4)), backgroundColor: `${band.color}bb` }}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => onHandleDown(e, band.pieceIndex, "end")}
              onPointerMove={onHandleMove}
              onPointerUp={onHandleUp}
              onPointerCancel={onHandleCancel}
              onKeyDown={(e) => onHandleKeyDown(e, band.pieceIndex, "end", span.end)}
            />
            {width >= 38 ? (
              <span className="pointer-events-none truncate rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold text-white max-w-full">
                {dragInfo?.index === band.pieceIndex ? clock(dragInfo.time) : band.name}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

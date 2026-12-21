"use client";

import { useEditor } from "@/store/editorStore";
import { usePickView, effectivePickView } from "@/lib/coach/pickView";
import {
  useTimelinePick,
  isSessionCurrent,
  type TimelinePickSession,
} from "@/lib/coach/timelinePickStore";
import { useMomentActive } from "./useActiveMoment";
import { clipsKey } from "@/lib/coach/listenVideo";
import { bandPixelRect, zoomRangeForBands } from "@/lib/coach/timelineBands";
import { clock } from "@/lib/coach/pickCard";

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
      <button
        type="button"
        data-testid="coach-zoom-parts"
        className="ml-auto shrink-0 rounded-md border border-white/20 px-2 py-0.5 text-[12px] font-medium text-white/90 hover:bg-white/10"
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
  );
}

export function CoachBandsLayer(props: {
  pxPerSec: number;
  top: number;
  height: number;
}) {
  const session = useActiveCoachBands();

  if (!session) {
    return null;
  }

  return (
    <div
      className="pointer-events-none absolute left-0 right-0 z-20"
      style={{ top: props.top, height: props.height }}
      data-testid="coach-timeline-bands"
    >
      {session.bands.map((band) => {
        const { left, width } = bandPixelRect(band, props.pxPerSec);
        return (
          <button
            type="button"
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
            {width >= 38 ? (
              <span className="pointer-events-none truncate rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold text-white max-w-full">
                {band.name}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

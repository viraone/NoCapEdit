"use client";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Film, Volume2, MessageSquare, Type, Music } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import type { VideoProject } from "@/lib/models/project";
import { projectDuration } from "@/lib/models/timeline";
import { fmtTime } from "@/lib/chat/reelFacts";
import { timelinePieces, pieceAtTime, rulerTicks, timeAtX, maxZoom, type TimelinePiece } from "@/lib/chat/timelineModel";
import { Filmstrip } from "@/components/timeline/Filmstrip";
import { ChatTimelineLanes, LANE_ROWS } from "@/components/chat/ChatTimelineLanes";
import { ChatPieceActions } from "@/components/chat/ChatPieceActions";
import { ChatHoverPreview } from "@/components/chat/ChatHoverPreview";
import { useReelChat } from "@/lib/chat/chatStore";
import { videoPrint } from "@/lib/chat/planChanges";
import { pendingChanges, timelineMarks, type TimelineMarks } from "@/lib/chat/timelineMarks";
import { pieceLabel } from "@/lib/chat/pieceLabels";
import { useSwipeRisks } from "@/components/chat/useSwipeRisks";

const ROWS = [
  { name: "", height: 20 },
  { name: "Pieces", height: 72 },
  ...LANE_ROWS,
];
const LEFT_COL_WIDTH = 76;

const ROW_ICONS: Record<string, React.ComponentType<{ size?: number }>> = {
  Pieces: Film,
  Sound: Volume2,
  Captions: MessageSquare,
  "On screen": Type,
  Music: Music,
};

export function ChatTimeline({ zoomSlot }: { zoomSlot?: HTMLElement | null }) {
  const project = useEditor((s) => s.project);
  const duration = useEditor((s) => (s.project ? projectDuration(s.project.clips) : 0));
  const [zoom, setZoom] = useState(1);
  const [visibleWidth, setVisibleWidth] = useState(0);
  const [hover, setHover] = useState<{ time: number; x: number; width: number } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const projectId = project?.id;
  const messages = useReelChat((s) => (projectId ? s.threads[projectId] : undefined));
  const print = useMemo(() => (project ? videoPrint(project) : ""), [project]);
  const marks = useMemo(() => timelineMarks(pendingChanges(messages, print)), [messages, print]);

  const risks = useSwipeRisks(project);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setVisibleWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pieces = useMemo(() => (project ? timelinePieces(project) : []), [project]);
  const maxZ = maxZoom(visibleWidth);
  const effectiveZoom = Math.min(zoom, maxZ);
  const contentWidth = visibleWidth * effectiveZoom;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { currentTime } = useEditor.getState();
    const playheadX = (currentTime / duration) * contentWidth;
    el.scrollLeft = Math.max(0, playheadX - el.clientWidth / 2);
  }, [contentWidth, duration]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const unsub = useEditor.subscribe((state) => {
      if (!state.isPlaying || effectiveZoom <= 1) return;
      const playheadX = (state.currentTime / duration) * contentWidth;
      const scrollLeft = el.scrollLeft;
      const visible = el.clientWidth;
      if (playheadX < scrollLeft + 20 || playheadX > scrollLeft + visible - 40) {
        el.scrollLeft = Math.max(0, playheadX - 40);
      }
    });
    return () => unsub();
  }, [effectiveZoom, contentWidth, duration]);

  if (!project || duration === 0) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    const rect = target.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const t = timeAtX(x, contentWidth, duration);
    useEditor.getState().seek(t);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const t = timeAtX(x, contentWidth, duration);
    useEditor.getState().seek(t);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleContentPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const target = e.currentTarget;
    const rect = target.getBoundingClientRect();
    const xInContent = e.clientX - rect.left;
    const t = timeAtX(xInContent, contentWidth, duration);
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const wrapperRect = wrapper.getBoundingClientRect();
    const xInWrapper = e.clientX - wrapperRect.left;
    setHover({ time: t, x: xInWrapper, width: wrapperRect.width });
  };

  const handleContentPointerLeave = () => {
    setHover(null);
  };

  const zoomSteps = [1, 2, 4, 8].filter((z) => z < maxZ).concat(maxZ);
  const canZoomOut = zoomSteps.some((z) => z < effectiveZoom);
  const canZoomIn = zoomSteps.some((z) => z > effectiveZoom);

  const handleZoomOut = () => {
    if (!canZoomOut) return;
    const below = zoomSteps.filter((z) => z < effectiveZoom);
    setZoom(below[below.length - 1]);
  };

  const handleZoomIn = () => {
    if (!canZoomIn) return;
    const above = zoomSteps.filter((z) => z > effectiveZoom);
    setZoom(above[0]);
  };

  return (
    <div className="flex flex-col border-t border-coach-line bg-coach-bg px-1" data-chat-timeline>
      <div className="flex">
        <div className="shrink-0" style={{ width: LEFT_COL_WIDTH }}>
          {ROWS.map((row, i) => {
            const Icon = ROW_ICONS[row.name];
            return (
              <div
                key={i}
                className={`flex items-center text-[11px] text-coach-mute ${i > 0 ? "mt-1.5" : "justify-end pr-2 text-[10px] text-label-3"}`}
                style={{ height: row.height }}
              >
                {i === 0 ? (
                  <div className="flex items-center gap-1">
                    {zoomSlot &&
                      createPortal(
                        <div className="flex items-center gap-0.5 rounded-lg bg-coach-raise p-0.5">
                          <button
                            type="button"
                            aria-label="Zoom out"
                            data-chat-zoom-out
                            disabled={!canZoomOut}
                            onClick={handleZoomOut}
                            onMouseDown={(e) => e.preventDefault()}
                            className="h-7 w-7 rounded-md text-[14px] text-white hover:bg-coach-edge disabled:opacity-40"
                          >
                            −
                          </button>
                          <span data-chat-zoom className="text-[12px] text-white min-w-7 text-center">{effectiveZoom}×</span>
                          <button
                            type="button"
                            aria-label="Zoom in"
                            data-chat-zoom-in
                            disabled={!canZoomIn}
                            onClick={handleZoomIn}
                            onMouseDown={(e) => e.preventDefault()}
                            className="h-7 w-7 rounded-md text-[14px] text-white hover:bg-coach-edge disabled:opacity-40"
                          >
                            +
                          </button>
                        </div>,
                        zoomSlot
                      )}
                  </div>
                ) : Icon ? (
                  <div className="flex items-center gap-1">
                    <Icon size={13} />
                    <span>{row.name}</span>
                  </div>
                ) : (
                  row.name
                )}
              </div>
            );
          })}
        </div>
        <div ref={wrapperRef} className="relative ml-1.5 flex min-w-0 flex-1">
          <div
            ref={scrollRef}
            className="min-w-0 flex-1 overflow-x-auto overflow-y-hidden"
            data-chat-timeline-scroll
          >
            <div
              className="relative cursor-pointer select-none"
              style={{ width: contentWidth, touchAction: "none" }}
              onPointerDown={handlePointerDown}
              onPointerMove={(e) => {
                handlePointerMove(e);
                handleContentPointerMove(e);
              }}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onPointerLeave={handleContentPointerLeave}
            >
              <RulerRow duration={duration} contentWidth={contentWidth} />
              <PiecesRow pieces={pieces} duration={duration} contentWidth={contentWidth} marks={marks} risks={risks} project={project} />
              <ChatTimelineLanes project={project} pieces={pieces} duration={duration} contentWidth={contentWidth} marks={marks} />
              <Playhead duration={duration} contentWidth={contentWidth} />
            </div>
          </div>
          {hover && (
            <ChatHoverPreview
              pieces={pieces}
              time={hover.time}
              x={hover.x}
              containerWidth={hover.width}
            />
          )}
        </div>
      </div>
      <ChatPieceActions pieces={pieces} />
    </div>
  );
}

const RulerRow = memo(function RulerRow({ duration, contentWidth }: { duration: number; contentWidth: number }) {
  const ticks = useMemo(() => rulerTicks(duration, contentWidth), [duration, contentWidth]);
  return (
    <div className="relative h-[20px] border-b border-sys-gray4">
      {ticks.map((tick, i) => {
        const left = (tick.t / duration) * contentWidth;
        const isLast = i === ticks.length - 1;
        return (
          <div
            key={tick.t}
            className="absolute top-0 h-full border-l border-sys-gray4"
            style={{ left }}
          >
            <span
              className={`absolute top-0.5 left-1 font-mono text-[9px] text-label-3 ${isLast ? "max-w-[calc(100%-4px)] overflow-hidden" : ""}`}
            >
              {tick.label}
            </span>
          </div>
        );
      })}
    </div>
  );
});

const PiecesRow = memo(function PiecesRow({ pieces, duration, contentWidth, marks, risks, project }: { pieces: TimelinePiece[]; duration: number; contentWidth: number; marks: TimelineMarks; risks: { start: number; end: number; why: string }[]; project: VideoProject }) {
  const currentPieceId = useEditor((s) => {
    const t = s.currentTime;
    const p = pieceAtTime(pieces, t);
    return p ? p.clipId : null;
  });

  return (
    <div className="relative mt-1.5 h-[72px]">
      {pieces.map((piece) => {
        const left = (piece.start / duration) * contentWidth;
        const width = ((piece.end - piece.start) / duration) * contentWidth;
        const isCurrent = piece.clipId === currentPieceId;
        const label = pieceLabel(project, piece, pieces);
        const title = `Piece ${piece.number}: ${label}, ${fmtTime(piece.start)} to ${fmtTime(piece.end)}`;
        const mark = marks.pieces[piece.clipId];
        const isCut = mark?.kind === "cut";

        return (
          <div
            key={piece.clipId}
            data-chat-piece={piece.clipId}
            data-current={isCurrent ? "true" : undefined}
            data-chat-mark={mark ? mark.kind : undefined}
            className={`absolute top-0 h-full overflow-hidden rounded-lg ${mark ? (isCut ? "border-2 border-dashed border-red-500" : "border-2 border-dashed border-amber-500") : isCurrent ? "border-2 border-white opacity-100" : "opacity-85"}`}
            style={{ left, width: Math.max(0, width - 3) }}
            title={title}
          >
            {width >= 8 && (
              <div className={isCut ? "opacity-40" : undefined}>
                <Filmstrip
                  assetId={piece.clip.assetId}
                  inPoint={piece.clip.inPoint}
                  outPoint={piece.clip.outPoint}
                  width={width}
                  height={72}
                />
              </div>
            )}
            {mark && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <span className={`max-w-[90%] truncate rounded-full bg-black/70 px-1.5 py-0.5 text-[9px] ${isCut ? "text-red-400" : "text-amber-400"}`}>
                  {mark.label}
                </span>
              </div>
            )}
            {width >= 20 && (
              <div className="absolute top-0 left-0 rounded-md bg-coach-bg px-1.5 text-[11px] text-white">
                {piece.number}
              </div>
            )}
            {width >= 44 && (
              <div className="absolute bottom-0 left-0 right-0 bg-coach-bg/85 px-1.5 py-0.5 text-[11px] text-white truncate">
                {label}
              </div>
            )}
          </div>
        );
      })}
      {risks.map((risk, i) => {
        const left = (risk.start / duration) * contentWidth;
        const width = ((risk.end - risk.start) / duration) * contentWidth;
        return (
          <div
            key={i}
            data-chat-risk
            title={risk.why}
            className="pointer-events-none absolute top-0 h-[4px] rounded-full bg-coach-bad z-20"
            style={{ left, width: Math.max(0, width) }}
          />
        );
      })}
    </div>
  );
});

function Playhead({ duration, contentWidth }: { duration: number; contentWidth: number }) {
  const currentTime = useEditor((s) => s.currentTime);
  const left = (currentTime / duration) * contentWidth;

  return (
    <div
      className="pointer-events-none absolute top-0 bottom-0 z-10 w-[2px] bg-white"
      style={{ left }}
      data-chat-playhead
    >
      <div className="absolute -top-1 -left-[4px] h-[10px] w-[10px] rounded-[3px] bg-white" />
    </div>
  );
}

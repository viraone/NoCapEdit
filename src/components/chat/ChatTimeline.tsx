"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { projectDuration } from "@/lib/models/timeline";
import { fmtTime } from "@/lib/chat/reelFacts";
import { timelinePieces, pieceAtTime, rulerTicks, timeAtX, type TimelinePiece } from "@/lib/chat/timelineModel";
import { Filmstrip } from "@/components/timeline/Filmstrip";
import { ChatTimelineLanes, LANE_ROWS } from "@/components/chat/ChatTimelineLanes";

const ROWS = [
  { name: "", height: 20 },
  { name: "Pieces", height: 56 },
  ...LANE_ROWS,
];
const LEFT_COL_WIDTH = 64;

export function ChatTimeline() {
  const project = useEditor((s) => s.project);
  const duration = useEditor((s) => (s.project ? projectDuration(s.project.clips) : 0));
  const [zoom, setZoom] = useState(1);
  const [visibleWidth, setVisibleWidth] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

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
  const contentWidth = visibleWidth * zoom;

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

  return (
    <div className="flex flex-col border-t border-sys-gray4 bg-sys-gray5" data-chat-timeline>
      <div className="flex">
        <div className="shrink-0" style={{ width: LEFT_COL_WIDTH }}>
          {ROWS.map((row, i) => (
            <div
              key={i}
              className="flex items-center justify-end pr-2 text-[10px] text-label-3"
              style={{ height: row.height }}
            >
              {row.name}
            </div>
          ))}
        </div>
        <div
          ref={scrollRef}
          className="min-w-0 flex-1 overflow-x-auto overflow-y-hidden"
          data-chat-timeline-scroll
        >
          <div
            className="relative cursor-pointer select-none"
            style={{ width: contentWidth, touchAction: "none" }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <RulerRow duration={duration} contentWidth={contentWidth} />
            <PiecesRow pieces={pieces} duration={duration} contentWidth={contentWidth} />
            <ChatTimelineLanes project={project} pieces={pieces} duration={duration} contentWidth={contentWidth} />
            <Playhead duration={duration} contentWidth={contentWidth} />
          </div>
        </div>
      </div>
    </div>
  );
}

function RulerRow({ duration, contentWidth }: { duration: number; contentWidth: number }) {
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
}

function PiecesRow({ pieces, duration, contentWidth }: { pieces: TimelinePiece[]; duration: number; contentWidth: number }) {
  const currentPieceId = useEditor((s) => {
    const t = s.currentTime;
    const p = pieceAtTime(pieces, t);
    return p ? p.clipId : null;
  });

  return (
    <div className="relative h-[56px] border-b border-sys-gray4">
      {pieces.map((piece) => {
        const left = (piece.start / duration) * contentWidth;
        const width = ((piece.end - piece.start) / duration) * contentWidth;
        const isCurrent = piece.clipId === currentPieceId;
        const title = `Piece ${piece.number}: ${piece.name}, ${fmtTime(piece.start)} to ${fmtTime(piece.end)}`;

        return (
          <div
            key={piece.clipId}
            data-chat-piece={piece.clipId}
            data-current={isCurrent ? "true" : undefined}
            className={`absolute top-0 h-full overflow-hidden rounded ${isCurrent ? "border-2 border-sys-blue" : "border border-sys-gray4"}`}
            style={{ left, width: Math.max(0, width - 1) }}
            title={title}
          >
            {width >= 8 && (
              <Filmstrip
                assetId={piece.clip.assetId}
                inPoint={piece.clip.inPoint}
                outPoint={piece.clip.outPoint}
                width={width}
                height={56}
              />
            )}
            <div className="absolute bottom-0 left-0 flex items-center bg-black/50 px-1 py-0.5 text-[10px] text-white">
              {width >= 24 && <span>{piece.number}</span>}
              {width >= 80 && <span className="truncate ml-1">· {piece.name}</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Playhead({ duration, contentWidth }: { duration: number; contentWidth: number }) {
  const currentTime = useEditor((s) => s.currentTime);
  const left = (currentTime / duration) * contentWidth;

  return (
    <div
      className="pointer-events-none absolute top-0 bottom-0 z-10 w-[2px] bg-sys-red"
      style={{ left }}
      data-chat-playhead
    >
      <div className="absolute -top-1 -left-[3px] h-2 w-2 rounded-full bg-sys-red" />
    </div>
  );
}

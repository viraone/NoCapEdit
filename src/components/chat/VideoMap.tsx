"use client";

import { useRef, useState } from "react";
import { mapBars, barOwner, dragEdge } from "@/lib/coach/videoMap";
import { clock } from "@/lib/coach/pickCard";
import type { Span } from "@/lib/coach/editPiece";

const COLORS = ["#8fb8ff", "#5fe0a8", "#c99bff", "#ffc14d"];
const BAR_COUNT = 140;

export function VideoMap(props: {
  levels: number[];
  pieces: Span[];
  order: number[];
  videoSeconds: number;
  gaps: { start: number; end: number }[];
  disabled: boolean;
  onChange: (spans: Span[]) => void;
  onPlay: (index: number) => void;
}) {
  const { levels, pieces, order, videoSeconds, gaps, disabled, onChange, onPlay } = props;
  const rowRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<Span[] | null>(null);
  const [dragInfo, setDragInfo] = useState<{ index: number; edge: "start" | "end"; time: number } | null>(null);

  if (videoSeconds <= 0) {
    return null;
  }

  const displayPieces = draft ?? pieces;
  const bars = mapBars(levels, BAR_COUNT);

  const handleBarClick = (i: number) => {
    if (disabled) return;
    const from = (i * videoSeconds) / BAR_COUNT;
    const to = ((i + 1) * videoSeconds) / BAR_COUNT;
    const owner = barOwner(displayPieces, from, to);
    if (owner && !owner.cut) {
      onPlay(owner.index);
    }
  };

  const handlePointerDown = (e: React.PointerEvent, index: number, edge: "start" | "end") => {
    if (disabled) return;
    e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    const rect = rowRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const seconds = (x / rect.width) * videoSeconds;
    const newDraft = dragEdge(pieces, index, edge, seconds, videoSeconds, gaps);
    setDraft(newDraft);
    setDragInfo({ index, edge, time: seconds });
  };

  const handlePointerMove = (e: React.PointerEvent, index: number, edge: "start" | "end") => {
    if (disabled || !dragInfo) return;
    const rect = rowRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const seconds = (x / rect.width) * videoSeconds;
    const newDraft = dragEdge(pieces, index, edge, seconds, videoSeconds, gaps);
    setDraft(newDraft);
    setDragInfo({ index, edge, time: seconds });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (disabled) return;
    (e.target as Element).releasePointerCapture(e.pointerId);
    if (draft && JSON.stringify(draft) !== JSON.stringify(pieces)) {
      onChange(draft);
    }
    setDraft(null);
    setDragInfo(null);
  };

  const handlePointerCancel = () => {
    setDraft(null);
    setDragInfo(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent, index: number, edge: "start" | "end", time: number) => {
    if (disabled) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const step = e.shiftKey ? 1 : 0.1;
      const delta = e.key === "ArrowLeft" ? -step : step;
      const newTime = time + delta;
      const newSpans = dragEdge(pieces, index, edge, newTime, videoSeconds, []);
      onChange(newSpans);
    }
  };

  return (
    <div data-testid="coach-video-map" className="rounded-[10px] bg-black/25 p-2.5 flex flex-col gap-2">
      <div className="text-[13px] text-coach-mute">
        Your whole video. Lit parts are kept. Drag an edge to change one.
      </div>
      <div className="relative">
        <div
          ref={rowRef}
          className="flex items-end h-[56px] gap-[2px]"
        >
          {bars.map((level, i) => {
            const from = (i * videoSeconds) / BAR_COUNT;
            const to = ((i + 1) * videoSeconds) / BAR_COUNT;
            const owner = barOwner(displayPieces, from, to);
            let color = "rgba(255,255,255,0.15)";
            let opacity = 1;
            if (owner) {
              const colorIndex = order.indexOf(owner.index) % 4;
              color = COLORS[colorIndex];
              if (owner.cut) {
                opacity = 0.3;
              }
            }
            const height = 8 + level * 40;
            return (
              <div
                key={i}
                className="flex-1"
                style={{
                  height: `${height}px`,
                  backgroundColor: color,
                  opacity,
                  cursor: owner && !owner.cut && !disabled ? "pointer" : "default",
                }}
                onClick={() => handleBarClick(i)}
              />
            );
          })}
        </div>
        {displayPieces.map((span, index) => {
          const colorIndex = order.indexOf(index) % 4;
          const color = COLORS[colorIndex];
          const startPercent = (span.start / videoSeconds) * 100;
          const endPercent = (span.end / videoSeconds) * 100;
          const n = order.indexOf(index) + 1;
          const isDraggingStart = dragInfo?.index === index && dragInfo?.edge === "start";
          const isDraggingEnd = dragInfo?.index === index && dragInfo?.edge === "end";

          return (
            <div key={index}>
              <div
                role="slider"
                tabIndex={disabled ? -1 : 0}
                aria-label={`Start of piece ${n}`}
                aria-valuemin={0}
                aria-valuemax={videoSeconds}
                aria-valuenow={span.start}
                aria-valuetext={clock(span.start)}
                data-testid={`coach-map-start-${n}`}
                className="absolute top-0 h-1/2 w-[14px] -ml-[7px] touch-none cursor-ew-resize flex items-center justify-center"
                style={{ left: `${startPercent}%` }}
                onPointerDown={(e) => handlePointerDown(e, index, "start")}
                onPointerMove={(e) => handlePointerMove(e, index, "start")}
                onPointerUp={(e) => handlePointerUp(e)}
                onPointerCancel={handlePointerCancel}
                onKeyDown={(e) => handleKeyDown(e, index, "start", span.start)}
              >
                <div className="w-[3px] h-full" style={{ backgroundColor: color }} />
                <div
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-[9px] h-[9px] rounded-full"
                  style={{ backgroundColor: color }}
                />
                {isDraggingStart && (
                  <div className="absolute -top-6 text-[10px] text-white whitespace-nowrap">
                    {dragInfo.time.toFixed(1)}
                  </div>
                )}
              </div>
              <div
                role="slider"
                tabIndex={disabled ? -1 : 0}
                aria-label={`End of piece ${n}`}
                aria-valuemin={0}
                aria-valuemax={videoSeconds}
                aria-valuenow={span.end}
                aria-valuetext={clock(span.end)}
                data-testid={`coach-map-end-${n}`}
                className="absolute bottom-0 h-1/2 w-[14px] -ml-[7px] touch-none cursor-ew-resize flex items-center justify-center"
                style={{ left: `${endPercent}%` }}
                onPointerDown={(e) => handlePointerDown(e, index, "end")}
                onPointerMove={(e) => handlePointerMove(e, index, "end")}
                onPointerUp={(e) => handlePointerUp(e)}
                onPointerCancel={handlePointerCancel}
                onKeyDown={(e) => handleKeyDown(e, index, "end", span.end)}
              >
                <div className="w-[3px] h-full" style={{ backgroundColor: color }} />
                <div
                  className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[9px] h-[9px] rounded-full"
                  style={{ backgroundColor: color }}
                />
                {isDraggingEnd && (
                  <div className="absolute -top-6 text-[10px] text-white whitespace-nowrap">
                    {dragInfo.time.toFixed(1)}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex justify-between text-[13px] text-coach-mute">
        <span>0:00</span>
        <span>{clock(videoSeconds)}</span>
      </div>
    </div>
  );
}

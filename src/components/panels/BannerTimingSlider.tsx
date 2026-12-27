"use client";

import { useRef } from "react";
import { Play, Pause } from "lucide-react";
import { formatTime } from "@/lib/utils/time";

interface BannerTimingSliderProps {
  start: number;
  end: number;
  minTime: number;
  maxTime: number;
  playing: boolean;
  playTime?: number;
  onTogglePlay: () => void;
  onChange: (nextStart: number, nextEnd: number) => void;
}

export function BannerTimingSlider({
  start,
  end,
  minTime,
  maxTime,
  playing,
  playTime,
  onTogglePlay,
  onChange,
}: BannerTimingSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<"start" | "end" | null>(null);

  const span = Math.max(0.5, maxTime - minTime);
  const pct = (t: number) => Math.max(0, Math.min(100, ((t - minTime) / span) * 100));

  const timeFromClientX = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return minTime;
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const raw = minTime + frac * span;
    return Math.round(raw * 20) / 20;
  };

  const handlePointerDown = (e: React.PointerEvent, handle: "start" | "end") => {
    e.preventDefault();
    draggingRef.current = handle;
    (e.target as Element).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    const t = timeFromClientX(e.clientX);
    if (draggingRef.current === "start") {
      const nextStart = Math.max(minTime, Math.min(end - 0.25, t));
      onChange(Number(nextStart.toFixed(2)), end);
    } else {
      const nextEnd = Math.min(maxTime, Math.max(start + 0.25, t));
      onChange(start, Number(nextEnd.toFixed(2)));
    }
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  const handleKeyDown = (e: React.KeyboardEvent, handle: "start" | "end") => {
    let delta = 0;
    if (e.key === "ArrowLeft") delta = -0.1;
    if (e.key === "ArrowRight") delta = 0.1;
    if (delta === 0) return;
    e.preventDefault();
    if (handle === "start") {
      const nextStart = Math.max(minTime, Math.min(end - 0.25, start + delta));
      onChange(Number(nextStart.toFixed(2)), end);
    } else {
      const nextEnd = Math.min(maxTime, Math.max(start + 0.25, end + delta));
      onChange(start, Number(nextEnd.toFixed(2)));
    }
  };

  return (
    <div className="rounded-xl border border-white/10 bg-sys-gray5/70 px-3 py-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            data-banner-play
            onClick={onTogglePlay}
            aria-label={playing ? "Pause preview" : "Play preview"}
            className="h-8 w-8 rounded-full bg-sys-blue text-white flex items-center justify-center shrink-0"
          >
            {playing ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <span className="text-[13px] font-semibold text-white">When it shows</span>
        </div>
        <span className="text-[13px] font-medium tabular-nums text-label-2" data-banner-range>
          {formatTime(start)} to {formatTime(end)}
        </span>
      </div>
      <div className="px-2 py-1">
        <div
          ref={trackRef}
          data-banner-timing-track
          className="relative h-2 rounded-full bg-sys-gray3 select-none touch-none"
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
        >
          <div
            className="absolute inset-y-0 rounded-full bg-sys-green"
            style={{
              left: `${pct(start)}%`,
              width: `${Math.max(1, pct(end) - pct(start))}%`,
            }}
          />
          {playing && typeof playTime === "number" && (
            <div
              className="w-0.5 h-3.5 -top-0.75 bg-white absolute pointer-events-none"
              style={{ left: `${pct(playTime)}%` }}
            />
          )}
          <div
            data-banner-start-handle
            role="slider"
            tabIndex={0}
            aria-label="Start time"
            aria-valuemin={minTime}
            aria-valuemax={end - 0.25}
            aria-valuenow={start}
            className="h-5 w-5 rounded-full bg-white border-2 border-sys-green shadow cursor-ew-resize -translate-x-1/2 -translate-y-1/2 top-1/2 absolute"
            style={{ left: `${pct(start)}%` }}
            onPointerDown={(e) => handlePointerDown(e, "start")}
            onKeyDown={(e) => handleKeyDown(e, "start")}
          />
          <div
            data-banner-end-handle
            role="slider"
            tabIndex={0}
            aria-label="End time"
            aria-valuemin={start + 0.25}
            aria-valuemax={maxTime}
            aria-valuenow={end}
            className="h-5 w-5 rounded-full bg-white border-2 border-sys-green shadow cursor-ew-resize -translate-x-1/2 -translate-y-1/2 top-1/2 absolute"
            style={{ left: `${pct(end)}%` }}
            onPointerDown={(e) => handlePointerDown(e, "end")}
            onKeyDown={(e) => handleKeyDown(e, "end")}
          />
        </div>
      </div>
    </div>
  );
}

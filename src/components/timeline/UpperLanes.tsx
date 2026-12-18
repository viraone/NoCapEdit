"use client";
import { X } from "lucide-react";
import type { UpperClip } from "@/lib/models/project";
import { upperRange } from "@/lib/models/upper";
import { formatTime } from "@/lib/utils/time";
import { cx } from "@/lib/utils/cx";
import { UPPER_LANE_H } from "./laneConstants";

export function UpperLanes(props: { upper: UpperClip; total: number; pxPerSec: number; selected: boolean; onSelect: () => void; onRemove: () => void }) {
  const { upper, total, pxPerSec, selected, onSelect, onRemove } = props;
  const range = upperRange(upper, total);
  if (!range) {
    return (
      <>
        <div className="relative border-b border-sys-gray5/70" style={{ height: UPPER_LANE_H }}>
          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[12px] text-white/30">Out of range</span>
        </div>
        <div className="relative border-b border-sys-gray5/70" style={{ height: UPPER_LANE_H }} />
      </>
    );
  }
  const left = range.start * pxPerSec;
  const width = (range.end - range.start) * pxPerSec;
  const hasAudio = upper.clip.hasAudio;
  return (
    <>
      <div className="relative border-b border-sys-gray5/70" style={{ height: UPPER_LANE_H }}>
        <div
          className={cx(
            "absolute flex cursor-pointer items-center overflow-hidden rounded border bg-sys-blue/40 border-sys-blue/70",
            selected && "ring-2 ring-white",
          )}
          style={{ left, width, top: 2, bottom: 2 }}
          title={upper.clip.name}
          onClick={onSelect}
        >
          <span className="truncate px-1.5 text-[12px] font-semibold text-white">{upper.clip.name}</span>
          <span className="ml-1 shrink-0 text-[12px] tabular-nums text-white/80">{formatTime(range.end - range.start)}</span>
          <button
            type="button"
            aria-label="Remove VIDEO 02"
            data-upper-remove
            className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-0.5 text-white/80 hover:bg-white/20 hover:text-white"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
          >
            <X size={12} />
          </button>
        </div>
      </div>
      <div className="relative border-b border-sys-gray5/70" style={{ height: UPPER_LANE_H }}>
        <div
          className={cx(
            "absolute flex cursor-pointer items-center overflow-hidden rounded border bg-sys-green/30 border-sys-green/60",
            !hasAudio && "opacity-50",
          )}
          style={{ left, width, top: 2, bottom: 2 }}
          onClick={onSelect}
        >
          <span className="truncate px-1.5 text-[12px] font-semibold text-white">{hasAudio ? "Sound" : "No sound"}</span>
        </div>
      </div>
    </>
  );
}

"use client";
import { X } from "lucide-react";
import type { UpperClip } from "@/lib/models/project";
import { upperRange } from "@/lib/models/upper";
import { formatTime } from "@/lib/utils/time";
import { cx } from "@/lib/utils/cx";
import { Filmstrip } from "./Filmstrip";
import { AudioWaveform } from "./AudioWaveform";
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
            "absolute overflow-hidden rounded-lg border-2 bg-sys-gray6 select-none cursor-pointer",
            selected ? "border-sys-blue ring-2 ring-sys-blue/40" : "border-sys-gray4",
          )}
          style={{ left, width, top: 4, bottom: 4 }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation(); // the lanes' background press would clear the selection
            onSelect();
          }}
        >
          <div className="absolute inset-y-0 left-0" style={{ width }}>
            <Filmstrip
              assetId={upper.clip.assetId}
              inPoint={Math.max(0, upper.clip.inPoint)}
              outPoint={Math.min(upper.clip.duration, upper.clip.outPoint)}
              width={width}
              height={UPPER_LANE_H - 12}
            />
          </div>
          <div className="absolute left-1 top-1 flex items-center gap-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[12px] font-semibold text-white">
            <span className="max-w-32 truncate">{upper.clip.name}</span>
            <span className="text-white/70">{formatTime(range.end - range.start)}</span>
            {upper.clip.speed !== 1 && <span className="text-sys-yellow">{upper.clip.speed}×</span>}
          </div>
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
            "absolute cursor-pointer overflow-hidden rounded-md border bg-sys-yellow/10",
            selected ? "border-sys-blue" : "border-sys-yellow/30",
            !hasAudio && "opacity-50",
          )}
          style={{ left, width, top: 4, bottom: 4 }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation(); // the lanes' background press would clear the selection
            onSelect();
          }}
        >
          {hasAudio ? (
            <AudioWaveform
              assetId={upper.clip.audioAssetId ?? upper.clip.assetId}
              inPoint={Math.max(0, upper.clip.inPoint)}
              outPoint={Math.min(upper.clip.duration, upper.clip.outPoint)}
              width={width}
              height={UPPER_LANE_H - 10}
              color="rgba(255,214,10,0.9)"
            />
          ) : (
            <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[12px] text-white/60">No sound</span>
          )}
        </div>
      </div>
    </>
  );
}

"use client";
import { useRef, useState } from "react";
import { X } from "lucide-react";
import type { UpperClip } from "@/lib/models/project";
import { upperRange } from "@/lib/models/upper";
import { formatTime } from "@/lib/utils/time";
import { cx } from "@/lib/utils/cx";
import { Filmstrip } from "./Filmstrip";
import { AudioWaveform } from "./AudioWaveform";
import { UPPER_LANE_H, CLICK_SLOP } from "./laneConstants";

export function UpperLanes(props: {
  pieces: UpperClip[];
  total: number;
  pxPerSec: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onCut: (id: string, t: number) => void;
  onMove: (id: string, start: number, done: boolean) => void;
}) {
  const { pieces, total, pxPerSec, selectedId, onSelect, onRemove, onCut, onMove } = props;
  const dragRef = useRef<{ startX: number; startPieceStart: number; lastStart: number; dragging: boolean } | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>, piece: UpperClip) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelect(piece.clip.id);
    dragRef.current = { startX: e.clientX, startPieceStart: piece.start, lastStart: piece.start, dragging: false };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>, piece: UpperClip) => {
    const d = dragRef.current;
    if (!d) return;
    if (!d.dragging && Math.abs(e.clientX - d.startX) > CLICK_SLOP) {
      d.dragging = true;
      setDraggingId(piece.clip.id);
    }
    if (d.dragging) {
      const newStart = d.startPieceStart + (e.clientX - d.startX) / pxPerSec;
      d.lastStart = newStart;
      onMove(piece.clip.id, newStart, false);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>, piece: UpperClip) => {
    const d = dragRef.current;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (d?.dragging) {
      onMove(piece.clip.id, d.lastStart, true);
      setDraggingId(null);
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    setDraggingId(null);
  };

  return (
    <>
      <div className="relative border-b border-sys-gray5/70" style={{ height: UPPER_LANE_H }}>
        {pieces.map((piece) => {
          const range = upperRange(piece, total);
          if (!range) return null;
          const left = range.start * pxPerSec;
          const width = (range.end - range.start) * pxPerSec;
          const selected = piece.clip.id === selectedId;
          const isDragging = draggingId === piece.clip.id;
          return (
            <div
              key={piece.clip.id}
              className={cx(
                "absolute overflow-hidden rounded-lg border-2 bg-sys-gray6 select-none",
                isDragging ? "cursor-grabbing" : "cursor-grab",
                selected ? "border-sys-blue ring-2 ring-sys-blue/40" : "border-sys-gray4",
              )}
              style={{ left, width, top: 4, bottom: 4 }}
              onPointerDown={(e) => handlePointerDown(e, piece)}
              onPointerMove={(e) => handlePointerMove(e, piece)}
              onPointerUp={(e) => handlePointerUp(e, piece)}
              onPointerCancel={handlePointerCancel}
              onDoubleClick={(e) => {
                e.stopPropagation();
                const r = e.currentTarget.getBoundingClientRect();
                onCut(piece.clip.id, piece.start + (e.clientX - r.left) / pxPerSec);
              }}
            >
              <div className="absolute inset-y-0 left-0" style={{ width }}>
                <Filmstrip
                  assetId={piece.clip.assetId}
                  inPoint={Math.max(0, piece.clip.inPoint)}
                  outPoint={Math.min(piece.clip.duration, piece.clip.outPoint)}
                  width={width}
                  height={UPPER_LANE_H - 12}
                />
              </div>
              <div className="absolute left-1 top-1 flex items-center gap-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[12px] font-semibold text-white">
                <span className="max-w-32 truncate">{piece.clip.name}</span>
                <span className="text-white/70">{formatTime(range.end - range.start)}</span>
                {piece.clip.speed !== 1 && <span className="text-sys-yellow">{piece.clip.speed}×</span>}
              </div>
              <button
                type="button"
                aria-label="Remove VIDEO 02 piece"
                data-upper-remove
                className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-0.5 text-white/80 hover:bg-white/20 hover:text-white"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(piece.clip.id);
                }}
              >
                <X size={12} />
              </button>
            </div>
          );
        })}
      </div>
      <div className="relative border-b border-sys-gray5/70" style={{ height: UPPER_LANE_H }}>
        {pieces.map((piece) => {
          const range = upperRange(piece, total);
          if (!range) return null;
          const left = range.start * pxPerSec;
          const width = (range.end - range.start) * pxPerSec;
          const selected = piece.clip.id === selectedId;
          const hasAudio = piece.clip.hasAudio;
          const isDragging = draggingId === piece.clip.id;
          return (
            <div
              key={piece.clip.id}
              className={cx(
                "absolute overflow-hidden rounded-md border bg-sys-yellow/10",
                isDragging ? "cursor-grabbing" : "cursor-grab",
                selected ? "border-sys-blue" : "border-sys-yellow/30",
                !hasAudio && "opacity-50",
                piece.muted && "opacity-40",
              )}
              style={{ left, width, top: 4, bottom: 4 }}
              onPointerDown={(e) => handlePointerDown(e, piece)}
              onPointerMove={(e) => handlePointerMove(e, piece)}
              onPointerUp={(e) => handlePointerUp(e, piece)}
              onPointerCancel={handlePointerCancel}
              onDoubleClick={(e) => {
                e.stopPropagation();
                const r = e.currentTarget.getBoundingClientRect();
                onCut(piece.clip.id, piece.start + (e.clientX - r.left) / pxPerSec);
              }}
            >
              {piece.muted && <span className="absolute right-1.5 top-1/2 z-10 -translate-y-1/2 text-[12px] font-semibold text-white/80">Muted</span>}
              {hasAudio ? (
                <AudioWaveform
                  assetId={piece.clip.audioAssetId ?? piece.clip.assetId}
                  inPoint={Math.max(0, piece.clip.inPoint)}
                  outPoint={Math.min(piece.clip.duration, piece.clip.outPoint)}
                  width={width}
                  height={UPPER_LANE_H - 10}
                  color="rgba(255,214,10,0.9)"
                />
              ) : (
                <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[12px] text-white/60">No sound</span>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

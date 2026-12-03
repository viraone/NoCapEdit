"use client";
import { fmtTime } from "@/lib/chat/reelFacts";
import { pieceAtTime, type TimelinePiece } from "@/lib/chat/timelineModel";
import { Filmstrip } from "@/components/timeline/Filmstrip";

export function ChatHoverPreview({ pieces, time, x, containerWidth }: { pieces: TimelinePiece[]; time: number; x: number; containerWidth: number }) {
  const piece = pieceAtTime(pieces, time);
  if (!piece) return null;

  const clip = piece.clip;
  const rawSource = clip.inPoint + (time - piece.start) * clip.speed;
  const clamped = Math.min(clip.outPoint - 0.05, Math.max(clip.inPoint, rawSource));
  const rounded = Math.round(clamped * 10) / 10;
  const left = Math.max(0, Math.min(containerWidth - 72, x - 36));

  return (
    <div
      data-chat-hover
      className="pointer-events-none absolute z-50 flex w-[72px] flex-col items-center"
      style={{ bottom: "100%", marginBottom: 4, left }}
    >
      <div className="relative h-[112px] w-[64px] overflow-hidden rounded bg-[#171717]">
        <Filmstrip
          assetId={clip.assetId}
          inPoint={rounded}
          outPoint={rounded + 0.02}
          width={64}
          height={112}
        />
      </div>
      <div className="mt-0.5 font-mono text-[10px] text-label-2">{fmtTime(time)}</div>
      <div className="w-full truncate text-center text-[9px] text-label-3">{piece.name}</div>
    </div>
  );
}

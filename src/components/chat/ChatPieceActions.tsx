"use client";

import { useMemo } from "react";
import { fmtTime } from "@/lib/chat/reelFacts";
import { pieceAtTime, type TimelinePiece } from "@/lib/chat/timelineModel";
import { pieceLabel } from "@/lib/chat/pieceLabels";
import { Filmstrip } from "@/components/timeline/Filmstrip";
import { useSwipeRisks } from "@/components/chat/useSwipeRisks";
import { useEditor } from "@/store/editorStore";

interface ChatPieceActionsProps {
  pieces: TimelinePiece[];
}

export function ChatPieceActions({ pieces }: ChatPieceActionsProps) {
  const currentPieceId = useEditor((s) => {
    const p = pieceAtTime(pieces, s.currentTime);
    return p ? p.clipId : null;
  });
  const piece = useMemo(
    () => pieces.find((p) => p.clipId === currentPieceId) ?? null,
    [pieces, currentPieceId]
  );
  const project = useEditor((s) => s.project);
  const risks = useSwipeRisks(project);

  if (!piece) return null;

  const duration = piece.end - piece.start;
  const timeLabel = `${fmtTime(piece.start)} – ${fmtTime(piece.end)} · ${duration.toFixed(1)} s`;
  const label = project ? pieceLabel(project, piece, pieces) : piece.name;
  const hasRisk = risks.some((r) => r.start < piece.end && r.end > piece.start);

  return (
    <div
      data-chat-piece-actions
      className="m-2 flex flex-wrap items-center gap-2.5 rounded-xl border border-coach-line bg-coach-card p-2.5"
    >
      <div className="relative h-[54px] w-[34px] shrink-0 overflow-hidden rounded-md">
        <Filmstrip
          assetId={piece.clip.assetId}
          inPoint={piece.clip.inPoint}
          outPoint={piece.clip.outPoint}
          width={34}
          height={54}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[14px] text-white">{label}</span>
        <span className="text-[12px] text-coach-mute">{timeLabel}</span>
        {hasRisk && (
          <span data-chat-piece-risk className="text-[11px] text-coach-bad">
            People may swipe here
          </span>
        )}
      </div>

    </div>
  );
}

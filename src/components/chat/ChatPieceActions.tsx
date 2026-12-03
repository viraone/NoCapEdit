"use client";

import { useEffect, useRef, useMemo } from "react";
import { Sparkles, Play } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import { engine } from "@/lib/playback/engine";
import { fmtTime } from "@/lib/chat/reelFacts";
import { useReelChat } from "@/lib/chat/chatStore";
import { pieceAtTime, type TimelinePiece } from "@/lib/chat/timelineModel";
import { pieceLabel } from "@/lib/chat/pieceLabels";
import { Filmstrip } from "@/components/timeline/Filmstrip";
import { useSwipeRisks } from "@/components/chat/useSwipeRisks";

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

  const unsubRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      if (unsubRef.current) {
        unsubRef.current();
        unsubRef.current = null;
      }
    };
  }, []);

  if (!piece) return null;

  const handleAsk = () => {
    const text = `About piece ${piece.number} "${piece.name}" (${fmtTime(piece.start)} to ${fmtTime(piece.end)}): `;
    useReelChat.getState().askAbout(text);
  };

  const handlePlay = () => {
    // Clean up any existing watch
    if (unsubRef.current) {
      unsubRef.current();
      unsubRef.current = null;
    }

    const start = piece.start;
    const end = piece.end;

    // Pause if playing
    if (useEditor.getState().isPlaying) {
      engine.pause();
    }

    // Seek to start
    useEditor.getState().seek(start);

    // Play
    engine.play();

    // Watch for end
    unsubRef.current = useEditor.subscribe((state) => {
      const { currentTime, isPlaying } = state;

      // Stop watching if user pauses
      if (!isPlaying) {
        if (unsubRef.current) {
          unsubRef.current();
          unsubRef.current = null;
        }
        return;
      }

      // Stop watching if time jumps outside range
      if (currentTime < start - 0.2 || currentTime > end + 0.5) {
        if (unsubRef.current) {
          unsubRef.current();
          unsubRef.current = null;
        }
        return;
      }

      // Stop watching if reached end
      if (currentTime >= end - 0.05) {
        if (unsubRef.current) {
          unsubRef.current();
          unsubRef.current = null;
        }
        engine.pause();
        useEditor.getState().seek(end - 0.02);
      }
    });
  };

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
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={handleAsk}
          data-chat-ask-piece
          className="flex items-center gap-1.5 rounded-lg bg-coach-blue px-3 py-1.5 text-[12px] text-white"
        >
          <Sparkles size={14} />
          Ask AI about this
        </button>
        <button
          type="button"
          onClick={handlePlay}
          onMouseDown={(e) => e.preventDefault()}
          data-chat-play-piece
          className="flex items-center gap-1.5 rounded-lg border border-coach-edge bg-coach-raise px-3 py-1.5 text-[12px] text-white"
        >
          <Play size={14} />
          Play just this
        </button>
      </div>
    </div>
  );
}

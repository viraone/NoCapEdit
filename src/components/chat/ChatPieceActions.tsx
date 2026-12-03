"use client";

import { useEffect, useRef, useMemo } from "react";
import { useEditor } from "@/store/editorStore";
import { engine } from "@/lib/playback/engine";
import { Button } from "@/components/ui/Button";
import { fmtTime } from "@/lib/chat/reelFacts";
import { useReelChat } from "@/lib/chat/chatStore";
import { pieceAtTime, type TimelinePiece } from "@/lib/chat/timelineModel";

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

  return (
    <div
      data-chat-piece-actions
      className="flex h-10 w-full shrink-0 items-center justify-between gap-2 border-t border-sys-gray4 px-3"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate text-sm font-medium">
          {piece.name}
        </span>
        <span className="shrink-0 font-mono text-xs text-label-3">
          {timeLabel}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={handleAsk}
          data-chat-ask-piece
          className="text-xs"
        >
          Ask AI about this
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={handlePlay}
          onMouseDown={(e) => e.preventDefault()}
          data-chat-play-piece
          className="text-xs"
        >
          Play just this
        </Button>
      </div>
    </div>
  );
}

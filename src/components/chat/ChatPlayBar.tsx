"use client";
import { useMemo } from "react";
import { Play, Pause, Undo2 } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import { engine } from "@/lib/playback/engine";
import { projectDuration } from "@/lib/models/timeline";
import { formatTimecode, formatTime } from "@/lib/utils/time";
import { Button } from "@/components/ui/Button";
import { ChatTimeline } from "@/components/chat/ChatTimeline";
import { timelinePieces, pieceAtTime } from "@/lib/chat/timelineModel";

export function ChatPlayBar() {
  const isPlaying = useEditor((s) => s.isPlaying);
  const currentTime = useEditor((s) => s.currentTime);
  const project = useEditor((s) => s.project);
  const duration = useEditor((s) => (s.project ? projectDuration(s.project.clips) : 0));
  const canUndo = useEditor((s) => s.past.length > 0);
  const { undo } = useEditor.getState();

  const pieces = useMemo(() => (project ? timelinePieces(project) : []), [project]);
  const currentPiece = useMemo(() => pieceAtTime(pieces, currentTime), [pieces, currentTime]);

  if (!project) return null;

  const pieceReadout = currentPiece
    ? `${currentPiece.name.length > 20 ? currentPiece.name.slice(0, 20) + "…" : currentPiece.name} · piece ${currentPiece.number} of ${pieces.length}`
    : null;

  return (
    <div className="flex w-full shrink-0 flex-col" data-chat-play-bar>
      <div className="flex h-11 items-center gap-2 px-3">
        <button
          type="button"
          onClick={() => engine.toggle()}
          disabled={duration === 0}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sys-blue text-white shadow-md shadow-sys-blue/30 transition-colors hover:bg-brand-400 disabled:opacity-40"
          title="Play / pause (Space)"
        >
          {isPlaying ? <Pause size={14} /> : <Play size={14} className="ml-0.5" />}
        </button>
        <span data-chat-timecode className="font-mono text-xl tabular-nums font-bold text-sys-blue">
          {formatTimecode(currentTime)}
        </span>
        <span className="text-label-3">/</span>
        <span className="text-label-2 text-sm">{formatTime(duration)}</span>
        {pieceReadout && (
          <span data-chat-piece-readout className="truncate text-xs text-label-3">
            {pieceReadout}
          </span>
        )}
        <div className="flex-1" />
        <Button variant="secondary" size="md" onClick={undo} disabled={!canUndo} title="Undo the last edit (⌘Z)" data-chat-undo>
          <Undo2 size={15} /> Undo
        </Button>
      </div>
      <ChatTimeline />
    </div>
  );
}

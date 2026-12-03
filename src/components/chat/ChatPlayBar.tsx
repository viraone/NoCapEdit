"use client";
import { useMemo, useState } from "react";
import { Play, Pause, Undo2, SkipBack, SkipForward } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import { engine } from "@/lib/playback/engine";
import { projectDuration } from "@/lib/models/timeline";
import { formatTimecode, formatTime } from "@/lib/utils/time";
import { Button } from "@/components/ui/Button";
import { ChatTimeline } from "@/components/chat/ChatTimeline";
import { timelinePieces, pieceAtTime } from "@/lib/chat/timelineModel";
import { pieceLabel, stepTime } from "@/lib/chat/pieceLabels";

export function ChatPlayBar() {
  const isPlaying = useEditor((s) => s.isPlaying);
  const currentTime = useEditor((s) => s.currentTime);
  const project = useEditor((s) => s.project);
  const duration = useEditor((s) => (s.project ? projectDuration(s.project.clips) : 0));
  const canUndo = useEditor((s) => s.past.length > 0);
  const { undo } = useEditor.getState();
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);

  const pieces = useMemo(() => (project ? timelinePieces(project) : []), [project]);
  const currentPiece = useMemo(() => pieceAtTime(pieces, currentTime), [pieces, currentTime]);

  if (!project) return null;

  const pieceReadout = currentPiece
    ? `${pieceLabel(project, currentPiece, pieces)} · piece ${currentPiece.number} of ${pieces.length}`
    : null;

  const seek = (t: number) => {
    useEditor.getState().seek(t);
  };

  return (
    <div className="flex w-full shrink-0 flex-col bg-coach-bg" data-chat-play-bar>
      <div className="flex min-h-14 flex-wrap items-center gap-2 px-3 py-1.5">
        <button
          type="button"
          aria-label="Previous piece"
          data-chat-prev
          disabled={duration === 0}
          onClick={() => seek(stepTime(pieces, currentTime, -1))}
          onMouseDown={(e) => e.preventDefault()}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-coach-raise border border-coach-edge text-white transition-colors hover:bg-coach-edge disabled:opacity-40"
        >
          <SkipBack size={14} />
        </button>
        <button
          type="button"
          onClick={() => engine.toggle()}
          disabled={duration === 0}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-coach-blue text-white transition-colors hover:bg-brand-400 disabled:opacity-40"
          title="Play / pause (Space)"
        >
          {isPlaying ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}
        </button>
        <button
          type="button"
          aria-label="Next piece"
          data-chat-next
          disabled={duration === 0}
          onClick={() => seek(stepTime(pieces, currentTime, 1))}
          onMouseDown={(e) => e.preventDefault()}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-coach-raise border border-coach-edge text-white transition-colors hover:bg-coach-edge disabled:opacity-40"
        >
          <SkipForward size={14} />
        </button>
        <div className="flex flex-col leading-tight">
          <span data-chat-timecode className="font-mono text-[20px] tabular-nums text-white">
            {formatTimecode(currentTime)}
          </span>
          <span className="text-[11px] text-coach-mute">of {formatTime(duration)}</span>
        </div>
        {pieceReadout && (
          <span data-chat-piece-readout className="rounded-full bg-coach-raise px-3 py-1 text-[12px] text-white truncate">
            {pieceReadout}
          </span>
        )}
        <div className="flex-1" />
        <div ref={setSlot} />
        <Button variant="secondary" size="md" onClick={undo} disabled={!canUndo} title="Undo the last edit (⌘Z)" data-chat-undo>
          <Undo2 size={15} /> Undo
        </Button>
      </div>
      <ChatTimeline zoomSlot={slot} />
    </div>
  );
}

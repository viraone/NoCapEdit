"use client";
import { Play, Pause, Undo2 } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import { engine } from "@/lib/playback/engine";
import { projectDuration } from "@/lib/models/timeline";
import { formatTimecode, formatTime } from "@/lib/utils/time";
import { Button } from "@/components/ui/Button";

export function ChatPlayBar() {
  const isPlaying = useEditor((s) => s.isPlaying);
  const currentTime = useEditor((s) => s.currentTime);
  const duration = useEditor((s) => (s.project ? projectDuration(s.project.clips) : 0));
  const canUndo = useEditor((s) => s.past.length > 0);
  const { seek, undo } = useEditor.getState();

  if (!useEditor.getState().project) return null;

  return (
    <div className="flex h-11 items-center gap-2 px-3" data-chat-play-bar>
      <button
        type="button"
        onClick={() => engine.toggle()}
        disabled={duration === 0}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sys-blue text-white shadow-md shadow-sys-blue/30 transition-colors hover:bg-brand-400 disabled:opacity-40"
        title="Play / pause (Space)"
      >
        {isPlaying ? <Pause size={14} /> : <Play size={14} className="ml-0.5" />}
      </button>
      <input
        type="range"
        min={0}
        max={duration || 0}
        step={0.01}
        value={Math.min(currentTime, duration)}
        onChange={(e) => seek(Number(e.target.value))}
        aria-label="Position"
        className="min-w-0 flex-1 accent-sys-blue"
      />
      <span className="shrink-0 font-mono text-[13px] tabular-nums">
        <span className="font-bold text-sys-blue">{formatTimecode(currentTime)}</span> <span className="text-label-3">/</span> <span className="text-label-2">{formatTime(duration)}</span>
      </span>
      <Button variant="secondary" size="md" onClick={undo} disabled={!canUndo} title="Undo the last edit (⌘Z)" data-chat-undo>
        <Undo2 size={15} /> Undo
      </Button>
    </div>
  );
}

"use client";

import { useEffect, useRef } from "react";
import { CheckCircle2, Undo2, Play } from "lucide-react";
import type { DoneInfo } from "@/lib/chat/doneInfo";
import { formatTime } from "@/lib/utils/time";
import { useEditor } from "@/store/editorStore";
import { engine } from "@/lib/playback/engine";
import { useDoneFlash } from "@/lib/chat/doneFlash";

export function DoneCard({
  count,
  done,
  undoable,
}: {
  count: number;
  done?: DoneInfo;
  undoable: boolean;
}) {
  const card = useRef<HTMLDivElement>(null);
  // The card is drawn under the suggestion, often below the fold: bring it into view.
  useEffect(() => {
    card.current?.scrollIntoView({ block: "nearest" });
    const timer1 = window.setTimeout(() => {
      card.current?.scrollIntoView({ block: "nearest" });
    }, 350);
    const timer2 = window.setTimeout(() => {
      card.current?.scrollIntoView({ block: "nearest" });
    }, 1000);
    return () => {
      window.clearTimeout(timer1);
      window.clearTimeout(timer2);
    };
  }, []);
  const showLength = done && Math.abs(done.after - done.before) >= 0.05;
  const showButtons = undoable || (done?.spot != null);

  const handleUndo = () => {
    useEditor.getState().undo();
  };

  const handlePlay = () => {
    if (done?.spot == null) return;
    const from = Math.max(0, Math.floor(done.spot - 1));
    useEditor.getState().seek(from);
    engine.play();
    useDoneFlash.getState().flash(done.spot);
  };

  return (
    <div ref={card} data-chat-done className="rounded-lg border border-[#1f6b45] bg-[#12261c] p-2 space-y-1.5">
      <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#4ade80]">
        <CheckCircle2 size={16} aria-hidden />
        <span>
          {count === 1 ? "Done · 1 change made" : `Done · ${count} changes made`}
        </span>
      </div>
      {showLength && (
        <p className="text-[12px] text-white" data-chat-done-length>
          Your video is now {formatTime(done.after)} (was {formatTime(done.before)}).
        </p>
      )}
      {showButtons && (
        <div className="flex flex-wrap gap-2">
          {undoable && (
            <button
              type="button"
              data-chat-done-undo
              onClick={handleUndo}
              className="flex min-h-7 items-center gap-1 rounded-md border border-sys-gray4 px-2.5 py-1 text-[12px] text-white hover:bg-white/10"
            >
              <Undo2 size={13} />
              <span>Undo</span>
            </button>
          )}
          {done?.spot != null && (
            <button
              type="button"
              data-chat-done-play
              onClick={handlePlay}
              className="flex min-h-7 items-center gap-1 rounded-md border border-sys-gray4 px-2.5 py-1 text-[12px] text-white hover:bg-white/10"
            >
              <Play size={13} />
              <span>Play from {formatTime(Math.max(0, Math.floor(done.spot - 1)), false)}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

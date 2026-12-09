"use client";

import { useEffect, useRef, useState } from "react";
import { replyChips, buildReplyText } from "@/lib/coach/replyAbout";

interface ReplyBoxProps {
  fix: string;
  onSend: (text: string) => boolean;
  onCancel: () => void;
}

export function ReplyBox({ fix, onSend, onCancel }: ReplyBoxProps) {
  const [text, setText] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  const send = () => {
    const built = buildReplyText(fix, text);
    if (!built) {
      setHint("Write a reply first");
      return;
    }
    if (!onSend(built)) {
      setHint("The coach is still answering. Try again in a moment.");
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onCancel();
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div className="mt-2 rounded-[10px] bg-coach-raise px-2.5 py-2">
      <textarea
        ref={ref}
        rows={2}
        value={text}
        placeholder="Tell the coach what you'd rather do"
        onChange={(e) => {
          setText(e.target.value);
          if (hint) setHint(null);
        }}
        onKeyDown={onKeyDown}
        className="w-full resize-none rounded-lg border border-coach-edge bg-coach-bg px-2.5 py-1.5 text-[12px] text-white outline-none"
      />

      <div className="mt-2 flex flex-wrap gap-1.5">
        {replyChips(fix).map((chip) => (
          <button
            key={chip}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const built = buildReplyText(fix, chip);
              if (!onSend(built)) {
                setHint("The coach is still answering. Try again in a moment.");
              }
            }}
            className="rounded-full border border-coach-edge bg-coach-bg px-2.5 py-0.5 text-[11px] text-white whitespace-nowrap"
          >
            {chip}
          </button>
        ))}
      </div>

      {hint && (
        <div className="mt-2 text-[11px] text-coach-mute">{hint}</div>
      )}

      <div className="mt-2 flex items-center justify-between">
        <span className="text-[11px] text-coach-mute">
          Return to send, Shift+Return for a new line
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-coach-edge bg-coach-bg px-2.5 py-1.5 text-[12px] text-coach-mute whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={send}
            className="rounded-lg border border-coach-edge bg-coach-bg px-2.5 py-1.5 text-[12px] text-white whitespace-nowrap"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}

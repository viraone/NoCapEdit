"use client";

import type { ReplyItem } from "@/lib/coach/replyThread";
import type { ChatMessage } from "@/lib/chat/chatStore";
import { ChangeCard } from "@/components/chat/ChangeCard";

interface ReplyThreadProps {
  items: ReplyItem[];
  busy?: boolean;
  projectId: string;
  messages: ChatMessage[];
}

export function ReplyThread({ items, busy = false, projectId, messages }: ReplyThreadProps) {
  if (items.length === 0) return null;

  return (
    <div
      role="log"
      aria-label="Replies about this suggestion"
      className="mt-2 space-y-1.5"
    >
      {items.map((item, idx) => {
        const answerMsg = item.answerId !== null ? messages.find((x) => x.id === item.answerId) : undefined;
        return (
          <div key={item.id}>
            <div className="max-w-[85%] ml-auto w-fit rounded-xl rounded-br-sm bg-sys-blue px-3 py-2 text-[12px] text-white whitespace-pre-wrap text-right [overflow-wrap:anywhere] select-text">
              {item.you}
            </div>
            <div className="mr-8 max-w-[85%] w-fit mt-1.5 rounded-xl rounded-bl-sm bg-sys-gray4 px-3 py-2 text-[12px] whitespace-pre-wrap [overflow-wrap:anywhere] select-text">
              {item.ai === null ? (
                busy && idx === items.length - 1 ? (
                  <span className="text-coach-mute">Answering…</span>
                ) : (
                  <span className="text-coach-mute">No answer came back. Reply again to retry.</span>
                )
              ) : (
                item.ai
              )}
            </div>
            {answerMsg && <ChangeCard projectId={projectId} message={answerMsg} />}
          </div>
        );
      })}
    </div>
  );
}

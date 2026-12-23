"use client";
import { useReelChat, type ChatMessage } from "@/lib/chat/chatStore";
import { clashLine } from "@/lib/chat/lengthClash";

export function LengthClashBox({ projectId, message }: { projectId: string; message: ChatMessage }) {
  const clash = message.proposal?.lengthClash;
  if (!clash) return null;

  return (
    <div data-chat-length-clash className="space-y-1">
      <p className="text-[11px] text-[#ffd60a]">{clashLine(clash)}</p>
      {clash.choice === undefined && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            data-chat-length-keep
            onClick={() => useReelChat.getState().chooseLength(projectId, message.id, "keep")}
            className="min-h-11 rounded bg-sys-gray4 px-3 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80"
          >
            Keep my parts
          </button>
          <button
            type="button"
            data-chat-length-trim
            onClick={() => useReelChat.getState().chooseLength(projectId, message.id, "trim")}
            className="min-h-11 rounded bg-sys-gray4 px-3 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80"
          >
            Trim to {clash.asked} s
          </button>
        </div>
      )}
    </div>
  );
}

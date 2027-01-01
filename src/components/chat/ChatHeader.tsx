"use client";

import { Sparkles, Maximize2, Minimize2, SquarePen, X } from "lucide-react";

export function ChatHeader(props: {
  coach: string;
  projectName: string;
  expanded: boolean;
  onToggleExpanded: () => void;
  onNewChat: () => void;
  newChatDisabled: boolean;
  onClose: () => void;
  extra?: React.ReactNode;
}) {
  return (
    <div
      data-chat-header
      className="flex items-center gap-1.5 border-b border-coach-line px-3 py-2"
    >
      <Sparkles size={16} className="shrink-0 text-white" aria-hidden />
      <div className="min-w-0 flex-1">
        <h4 className="text-[15px] font-semibold text-white">AI Chat</h4>
        <p data-chat-coach className="truncate text-[11px] text-coach-mute">
          {props.coach} · {props.projectName}
        </p>
      </div>
      {props.extra}
      <button
        type="button"
        data-chat-expand
        onClick={props.onToggleExpanded}
        aria-pressed={props.expanded}
        aria-label={props.expanded ? "Make the chat smaller" : "Make the chat bigger"}
        title={props.expanded ? "Make the chat smaller" : "Make the chat bigger"}
        className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg text-label-2 hover:bg-white/10 hover:text-white disabled:opacity-40"
      >
        {props.expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
      </button>
      <button
        type="button"
        data-chat-clear
        onClick={props.onNewChat}
        disabled={props.newChatDisabled}
        aria-label="New chat"
        title="New chat"
        className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg text-label-2 hover:bg-white/10 hover:text-white disabled:opacity-40"
      >
        <SquarePen size={15} />
      </button>
      <button
        type="button"
        data-chat-close
        onClick={props.onClose}
        aria-label="Close chat"
        title="Close chat"
        className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg text-label-2 hover:bg-white/10 hover:text-white disabled:opacity-40"
      >
        <X size={16} />
      </button>
    </div>
  );
}

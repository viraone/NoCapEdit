"use client";

import { useState, useSyncExternalStore } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { onWebsite } from "@/lib/chat/chatBridge";
import { ModelChip } from "@/components/chat/ModelChip";
import { loadChatEngine, saveChatEngine, subscribeChatEngine, type ChatEngine } from "@/lib/chat/chatEngine";

const noSubscription = () => () => undefined;

const CHOICES: { id: ChatEngine; name: string; label: string; note: string }[] = [
  { id: "deepseek", name: "DeepSeek (cloud)", label: "DeepSeek \u00b7 reads the words", note: "DeepSeek's cloud API. If it fails, the Mac Studio answers." },
  { id: "studio", name: "Mac Studio (Qwen)", label: "Mac Studio \u00b7 Qwen", note: "Your own Mac Studio. If it can't do it, DeepSeek does." },
];

export function ChatEnginePicker() {
  const website = useSyncExternalStore(noSubscription, onWebsite, () => false);
  const engine = useSyncExternalStore(subscribeChatEngine, loadChatEngine, () => "deepseek" as ChatEngine);
  const [open, setOpen] = useState(false);

  if (website) {
    return <ModelChip />;
  }

  const currentChoice = CHOICES.find((c) => c.id === engine) || CHOICES[0];
  const label = currentChoice.label;

  return (
    <div
      className="relative min-w-0"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          if (open) {
            e.stopPropagation();
          }
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        data-chat-engine={engine}
        aria-label="Choose the AI"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-[30px] max-w-full items-center gap-1 text-[12px] text-label-2 hover:text-white"
      >
        <span className="truncate">{label}</span>
        <ChevronsUpDown size={12} className="shrink-0" />
      </button>
      {open && (
        <div
          data-chat-engine-menu
          className="absolute bottom-full left-0 z-20 mb-1 w-64 rounded-xl border border-coach-edge bg-[#2c2c2e] p-1"
        >
          {CHOICES.map((choice) => (
            <button
              key={choice.id}
              type="button"
              data-chat-engine-choice={choice.id}
              aria-pressed={choice.id === engine}
              onClick={() => {
                saveChatEngine(choice.id);
                setOpen(false);
              }}
              className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-[#3a3a3e]"
            >
              <Check
                size={14}
                className={choice.id === engine ? "mt-0.5 shrink-0 text-white" : "mt-0.5 shrink-0 opacity-0"}
              />
              <span>
                <span className="block text-[13px] text-white">{choice.name}</span>
                <span className="block text-[11px] text-label-2">{choice.note}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

"use client";

import { useSyncExternalStore } from "react";
import { KeyRound } from "lucide-react";
import { onWebsite } from "@/lib/chat/chatBridge";
import { useKeyUi } from "@/lib/ai/keyUiStore";

const noSubscription = () => () => undefined;

export function AiKeyButton() {
  const website = useSyncExternalStore(noSubscription, onWebsite, () => false);
  if (!website) return null;

  return (
    <button
      type="button"
      title="Your AI key"
      data-ai-key-open
      onClick={() => useKeyUi.getState().openWindow()}
      className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs text-label-2 hover:bg-white/10 hover:text-white"
    >
      <KeyRound size={14} />
      AI key
    </button>
  );
}

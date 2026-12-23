"use client";

import { useSyncExternalStore } from "react";
import { Cpu, ChevronDown } from "lucide-react";
import { onWebsite } from "@/lib/chat/chatBridge";
import { useKeyUi } from "@/lib/ai/keyUiStore";
import { useModelUi } from "@/lib/ai/modelUiStore";
import { loadKey, subscribeKey } from "@/lib/ai/userKey";

const noSubscription = () => () => undefined;
// A plain string, so the same key gives the same snapshot (loadKey makes a new object each time).
const savedModel = () => {
  const k = loadKey();
  return k ? `${k.company}|${k.model}` : "";
};

export function ModelChip() {
  const website = useSyncExternalStore(noSubscription, onWebsite, () => false);
  const snap = useSyncExternalStore(subscribeKey, savedModel, () => "");
  if (!website || snap === "") return null;
  const cut = snap.indexOf("|");
  const saved = { company: snap.slice(0, cut), model: snap.slice(cut + 1) };

  const label = saved.model.slice(saved.model.lastIndexOf("/") + 1);

  return (
    <button
      type="button"
      data-model-chip
      data-model-chip-company={saved.company}
      aria-label="Change the AI model"
      title={`Model: ${saved.model}. Click to change.`}
      onClick={() => {
        if (saved.company === "openrouter") {
          useModelUi.getState().show();
        } else {
          useKeyUi.getState().openWindow();
        }
      }}
      className="flex h-[30px] max-w-[170px] shrink-0 items-center gap-1 rounded-lg border border-coach-line px-2 text-[11px] text-coach-mute hover:text-white"
    >
      <Cpu size={12} className="shrink-0" />
      <span className="truncate">{label}</span>
      <ChevronDown size={12} className="shrink-0" />
    </button>
  );
}

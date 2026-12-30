"use client";

import { Button } from "@/components/ui/Button";
import { useSharedKey } from "@/components/ai/useSharedKey";
import { companyById } from "@/lib/ai/keyProviders";
import { useKeyUi } from "@/lib/ai/keyUiStore";

export function AiKeyNote() {
  const { website, saved } = useSharedKey();

  if (!website) return null;

  if (!saved) {
    return (
      <div
        data-ai-key-note="none"
        className="space-y-2 rounded-lg border border-sys-blue/60 bg-sys-blue/10 p-3"
      >
        <p className="text-[13px] leading-snug text-white">
          No AI key yet. Add one key, saved in this browser, for Reels, the Highlight reel and Instagram coach.
        </p>
        <Button
          type="button"
          variant="primary"
          size="sm"
          data-ai-key-add
          onClick={() => useKeyUi.getState().openWindow()}
        >
          Add your AI key
        </Button>
      </div>
    );
  }

  const name = companyById(saved.company)?.name ?? saved.company;

  return (
    <div
      data-ai-key-note="saved"
      className="flex flex-wrap items-center gap-x-2 text-[12px] text-label-2"
    >
      <span>AI key: {name}</span>
      <button
        type="button"
        data-ai-key-change
        className="text-sys-blue hover:underline"
        onClick={() => useKeyUi.getState().openWindow()}
      >
        Change or remove
      </button>
    </div>
  );
}

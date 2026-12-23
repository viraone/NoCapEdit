"use client";

import { WORDS_ONLY_MODEL } from "@/lib/ai/webBridge";
import { useModelUi } from "@/lib/ai/modelUiStore";

/** Beside a note saying the model reads words only: opens "Pick a model" on its picture side. */
export function PickModelButton({ note }: { note: string | null | undefined }) {
  if (note !== WORDS_ONLY_MODEL) return null;
  return (
    <button
      type="button"
      data-pick-model
      onClick={() => useModelUi.getState().show(true)}
      className="ml-2 inline-flex min-h-7 self-start items-center rounded-lg border border-coach-line px-2.5 text-[12px] text-white hover:bg-white/10"
    >
      Pick a model
    </button>
  );
}

"use client";

import { Check } from "lucide-react";
import type { PublishStepKey } from "@/lib/coach/publishProgress";

interface PublishBarProps {
  states: ReturnType<typeof import("@/lib/coach/publishProgress").publishStates>;
  onPick: (key: PublishStepKey) => void;
  onBackToImprove: () => void;
}

export function PublishBar({ states, onPick, onBackToImprove }: PublishBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[14px]">
      <button
        type="button"
        aria-label="Back to Improve"
        onClick={onBackToImprove}
        className="text-coach-mute text-[14px] py-2 underline-offset-2 hover:underline"
      >
        Improve
      </button>
      <span className="h-px w-3 bg-coach-line" />
      {states.map((state, i) => (
        <span key={state.key} className="flex items-center gap-1.5">
          {i > 0 && <span className="h-px w-3 bg-coach-line" />}
          <button
            type="button"
            data-publish-step={state.key}
            aria-current={state.active ? "step" : undefined}
            onClick={() => onPick(state.key)}
            className={
              "flex items-center gap-1.5 rounded-lg px-3 py-2 transition-colors " +
              (state.active
                ? "bg-[#1c2c4d] font-medium text-white"
                : state.done
                  ? "text-sys-green"
                  : "text-coach-mute")
            }
          >
            {state.done && <Check size={16} />}
            {state.number} {state.label}
          </button>
        </span>
      ))}
    </div>
  );
}

export function NextStepButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      data-publish-next
      onClick={onClick}
      className="w-full rounded-xl bg-white px-4 py-3 text-[15px] font-medium text-black flex justify-center"
    >
      {label} →
    </button>
  );
}

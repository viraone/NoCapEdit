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
    <div className="flex flex-wrap items-stretch gap-1.5 text-[14px]">
      <button
        type="button"
        aria-label="Back to Improve"
        onClick={onBackToImprove}
        className="w-full text-left text-coach-mute text-[14px] py-2 underline-offset-2 hover:underline"
      >
        Improve
      </button>
      <span className="hidden h-px w-3 bg-coach-line" />
      {states.map((state, i) => (
        <span key={state.key} className="flex flex-1 items-center gap-1.5">
          {i > 0 && <span className="hidden h-px w-3 bg-coach-line" />}
          <button
            type="button"
            data-publish-step={state.key}
            aria-current={state.active ? "step" : undefined}
            onClick={() => onPick(state.key)}
            className={
              "flex flex-1 flex-col items-center gap-2 rounded-xl px-2 py-3 text-[13px] transition-colors " +
              (state.active
                ? "bg-[#1c2c4d] font-medium text-white"
                : state.done
                  ? "text-sys-green"
                  : "text-coach-mute")
            }
          >
            <span className={"flex h-9 w-9 items-center justify-center rounded-full text-[15px] font-medium " + (state.done ? "bg-sys-green/20 text-sys-green" : state.active ? "bg-white text-coach-bg" : "bg-white/10 text-coach-mute")}>
              {state.done ? <Check size={18} /> : state.number}
            </span>
            <span>{state.label}</span>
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

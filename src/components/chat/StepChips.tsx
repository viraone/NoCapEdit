"use client";

import { Check } from "lucide-react";
import type { CoachStep } from "@/lib/coach/coachSteps";

export function StepChips({ steps, lit, onPress, done = [] }: {
  steps: { id: CoachStep; label: string }[];
  lit: CoachStep | null;
  onPress: (id: CoachStep) => void;
  done?: CoachStep[];
}) {
  return (
    <div data-coach-steps className="flex flex-wrap gap-2">
      {steps.map((step) => {
        const extraProps =
          step.id === "hook" || step.id === "video" || step.id === "openings"
            ? { "data-coach-tab": step.id }
            : { "data-coach-stage": step.id };

        const isDone = done.includes(step.id);

        return (
          <button
            type="button"
            key={step.id}
            data-coach-step={step.id}
            data-coach-done={isDone ? "" : undefined}
            aria-pressed={lit === step.id}
            aria-label={isDone ? `${step.label}, done` : undefined}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPress(step.id)}
            className={
              "rounded-full border px-4 py-2 text-[14px] font-medium transition-colors flex items-center gap-1.5 " +
              (lit === step.id
                ? "border-coach-blue bg-[#1c2c4d] text-[#cfe0ff]"
                : "border-coach-edge bg-coach-raise text-white")
            }
            {...extraProps}
          >
            {isDone && (
              <Check
                size={14}
                strokeWidth={3}
                className="text-[#4ade80]"
                aria-hidden
              />
            )}
            {step.label}
          </button>
        );
      })}
    </div>
  );
}

"use client";

import type { CoachStep } from "@/lib/coach/coachSteps";

export function StepChips({ steps, lit, onPress }: {
  steps: { id: CoachStep; label: string }[];
  lit: CoachStep | null;
  onPress: (id: CoachStep) => void;
}) {
  return (
    <div data-coach-steps className="flex flex-wrap gap-2">
      {steps.map((step) => {
        const extraProps =
          step.id === "hook" || step.id === "video" || step.id === "openings"
            ? { "data-coach-tab": step.id }
            : { "data-coach-stage": step.id };

        return (
          <button
            type="button"
            key={step.id}
            data-coach-step={step.id}
            aria-pressed={lit === step.id}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPress(step.id)}
            className={
              "rounded-full border px-4 py-2 text-[14px] font-medium transition-colors " +
              (lit === step.id
                ? "border-coach-blue bg-[#1c2c4d] text-[#cfe0ff]"
                : "border-coach-edge bg-coach-raise text-white")
            }
            {...extraProps}
          >
            {step.label}
          </button>
        );
      })}
    </div>
  );
}

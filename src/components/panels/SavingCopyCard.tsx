"use client";
import { Check, Circle, Loader2 } from "lucide-react";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { cx } from "@/lib/utils/cx";

export type SavingStage = "saving" | "reading" | "ready";

const STEPS = [
  { label: "Saving a copy" },
  { label: "Reading sound and frames" },
  { label: "Ready to edit" },
];

export function SavingCopyCard(props: { name: string; size: number; stage: SavingStage; note?: string | null }) {
  const { name, size, stage, note } = props;
  const currentIndex = stage === "saving" ? 0 : stage === "reading" ? 1 : 2;

  return (
    <div role="status" className="rounded-xl border border-sys-gray4 bg-sys-gray5 p-3">
      <p className="truncate text-[13px] font-semibold" title={name}>{name}</p>
      <p className="text-[11px] text-label-2">{(size / 1e9).toFixed(1)} GB</p>

      <div className="mt-2">
        <ProgressBar value={stage === "ready" ? 1 : null} />
      </div>

      <ul className="mt-2 space-y-1.5">
        {STEPS.map((step, i) => {
          const finished = i < currentIndex || stage === "ready";
          const current = i === currentIndex && stage !== "ready";
          return (
            <li key={step.label}>
              <div className="flex items-center gap-2">
                {finished ? (
                  <Check size={14} className="shrink-0 text-sys-green" />
                ) : current ? (
                  <Loader2 size={14} className="shrink-0 animate-spin text-sys-blue" />
                ) : (
                  <Circle size={14} className="shrink-0 text-label-2" />
                )}
                <span className={cx("text-[13px]", finished || current ? "text-white" : "text-label-2")}>
                  {step.label}
                </span>
              </div>
              {note && stage === "reading" && i === 1 && (
                <p className="ml-6 mt-0.5 text-[11px] text-label-2">{note}</p>
              )}
            </li>
          );
        })}
      </ul>

      {stage !== "ready" && (
        <p className="mt-2 text-[11px] text-label-2">Keep this tab open</p>
      )}
    </div>
  );
}

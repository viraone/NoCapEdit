"use client";

import type { StoryPlan, StoryPart } from "@/lib/coach/storyPlan";

function cap(part: StoryPart): string {
  return part.charAt(0).toUpperCase() + part.slice(1);
}

export function StoryPlanBox({ plan, pieceNames }: { plan: StoryPlan; pieceNames?: string[] }) {
  return (
    <div data-testid="story-plan" className="rounded-[10px] bg-black/25 p-2.5 flex flex-col gap-1.5">
      <div className="text-[18px] font-medium text-coach-mute">Story plan</div>
      <div className="text-[15px] text-coach-mute">
        From pictures of the whole video and the words.
      </div>

      {plan.rows.map((row, i) => (
        <div key={i} data-testid="story-row" className="text-[16px]">
          {pieceNames?.[i] ?? (row.part ? cap(row.part) : `Piece ${i + 1}`)}
          <span className="text-[15px] text-coach-mute">
            {" "}
            {row.shows === "" ? "No picture seen here" : `On screen: ${row.shows}`}
          </span>
        </div>
      ))}

      {(() => {
        const missingLabels = plan.missing
          .map((p) => (p === "why" ? "How it works" : cap(p)))
          .filter((l) => !pieceNames?.includes(l));
        if (missingLabels.length === 0) return null;
        return (
          <div className="text-[16px] text-coach-warn">
            Missing: {missingLabels.join(", ")}
          </div>
        );
      })()}

      {plan.checks.map((check, i) => (
        <div
          key={i}
          data-testid="story-check"
          data-ok={check.ok ? "true" : "false"}
          className={`text-[16px] ${check.ok ? "text-[#5fe0a8]" : "text-coach-warn"}`}
        >
          {check.ok ? "✓ " : "⚠ "}
          {check.note}
        </div>
      ))}
    </div>
  );
}

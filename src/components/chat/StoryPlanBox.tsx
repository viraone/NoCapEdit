"use client";

import type { StoryPlan, StoryPart } from "@/lib/coach/storyPlan";

function cap(part: StoryPart): string {
  return part.charAt(0).toUpperCase() + part.slice(1);
}

export function StoryPlanBox({ plan }: { plan: StoryPlan }) {
  return (
    <div data-testid="story-plan" className="rounded-[10px] bg-black/25 p-2.5 flex flex-col gap-1.5">
      <div className="text-[11px] text-coach-mute">Story plan</div>
      <div className="text-[11px] text-coach-mute">
        From pictures of the whole video and the words.
      </div>

      {plan.rows.map((row, i) => (
        <div key={i} data-testid="story-row" className="text-[13px]">
          {row.part ? cap(row.part) : `Piece ${i + 1}`}
          <span className="text-[11px] text-coach-mute">
            {" "}
            {row.shows === "" ? "No picture seen here" : `On screen: ${row.shows}`}
          </span>
        </div>
      ))}

      {plan.missing.length > 0 && (
        <div className="text-coach-warn">
          Missing: {plan.missing.map(cap).join(", ")}
        </div>
      )}

      {plan.checks.map((check, i) => (
        <div
          key={i}
          data-testid="story-check"
          data-ok={check.ok ? "true" : "false"}
          className={check.ok ? "text-[#5fe0a8]" : "text-coach-warn"}
        >
          {check.ok ? "✓ " : "⚠ "}
          {check.note}
        </div>
      ))}
    </div>
  );
}

"use client";

import { Check, MoveHorizontal } from "lucide-react";
import type { JoinsRow } from "@/components/chat/useSmoothJoins";

export function JoinsRow({ row, number, testId = "coach-joins-row" }: { row: JoinsRow; number: number; testId?: string }) {
  return (
    <div className="mt-2" data-testid={testId}>
      <div className="flex items-center gap-2.5 rounded-[10px] bg-coach-raise px-2.5 py-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1c2c4d] text-[#8fb8ff] text-[11px]">
          {number}
        </span>
        <span className="flex-1 text-[12px] text-white">
          {row.text}
        </span>
        {row.state === "cut" ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={row.jump}
              className="flex items-center gap-1.5 rounded-lg border border-coach-edge bg-coach-bg px-2.5 py-1.5 text-[12px] text-white whitespace-nowrap"
            >
              Jump
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={row.apply}
              data-testid="coach-joins-fix"
              className="flex items-center gap-1.5 rounded-lg border border-coach-edge bg-coach-bg px-2.5 py-1.5 text-[12px] text-white whitespace-nowrap"
            >
              <MoveHorizontal size={12} />
              {row.button}
            </button>
          </div>
        ) : (
          <span className="flex items-center gap-1 text-[12px] text-sys-green whitespace-nowrap">
            <Check size={12} />
            Done. Applied.
          </span>
        )}
      </div>
      {row.state === "cut" && row.details.length > 0 && (
        <div className="ml-7 mt-1">
          {row.details.map((d, i) => (
            <p key={i} className="text-[11px] text-label-3">
              {d}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import type { HookMeasures } from "@/lib/coach/hookMeasures";
import { openingRows } from "@/lib/coach/hookOpening";
import { OPENING_EVIDENCE, KIND_LABEL } from "@/lib/coach/hookEvidence";

export function HookOpening({ measures }: { measures: HookMeasures }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const rows = openingRows(measures);

  return (
    <div className="rounded-xl border border-coach-line bg-coach-card p-3">
      <div className="text-[13px] text-white">How your opening compares</div>
      <div className="mt-1 text-[11px] text-coach-mute">
        Patterns from viral stand-up reels. They show what worked for others, not a guarantee.
      </div>
      <div className="mt-2 space-y-2">
        {rows.map((row) => {
          const isOpen = openId === row.id;
          const evidence = OPENING_EVIDENCE[row.id];

          return (
            <div
              key={row.id}
              data-hook-opening={row.id}
              className="rounded-[10px] bg-coach-raise px-2.5 py-2"
            >
              <div className="text-[11px] text-coach-mute">{row.label}</div>
              <div className="text-[13px] text-white">{row.value}</div>
              {row.note && (
                <div className="mt-1 text-[11px] text-coach-mute">{row.note}</div>
              )}

              <button
                type="button"
                data-hook-open-why={row.id}
                aria-expanded={isOpen}
                onClick={() => setOpenId(isOpen ? null : row.id)}
                className="mt-1.5 text-[11px] text-[#8fb8ff]"
              >
                {isOpen ? "Hide" : "Why?"}
              </button>

              {isOpen && (
                <div className="mt-2 space-y-1.5">
                  {evidence.map((point, i) => (
                    <div key={i} className="text-[11px]">
                      <span className="mr-1.5 inline-block rounded bg-[#1c2c4d] px-1.5 py-0.5 text-[10px] text-[#8fb8ff]">
                        {KIND_LABEL[point.kind]}
                      </span>
                      <span className="text-white">{point.text}</span>
                      <div className="mt-0.5 text-[10px] text-coach-mute">
                        Source: {point.source}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

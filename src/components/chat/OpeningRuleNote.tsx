"use client";

import type { CloseLine } from "@/lib/coach/openingRule";
import { RuleGate } from "./RuleGate";

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function OpeningRuleNote(props: {
  closest: CloseLine[];
  onPlay: (start: number, end: number) => void;
  onUse: (line: CloseLine) => void;
}) {
  const { closest, onPlay, onUse } = props;

  return (
    <div
      data-testid="coach-rule-note"
      onClick={(e) => e.stopPropagation()}
      className="bg-amber-500/10 border border-amber-500/40 rounded-lg p-4 flex flex-col gap-3"
    >
      <div className="text-[15px] font-medium text-amber-100">
        No line in this video meets your opening rule
      </div>

      {closest.length > 0 && (
        <div className="text-[15px] text-amber-200">
          Closest lines, and what each one breaks:
        </div>
      )}

      {closest.length > 0 && (
        <div className="flex flex-col gap-2">
          {closest.map((line, index) => (
            <RuleGate
              key={index}
              part="Opening"
              words={line.words}
              start={line.start}
              end={line.end}
              judged={[]}
            >
              {(guard) => (
                <div
                  data-testid="coach-rule-line"
                  className="flex flex-wrap items-center gap-2"
                >
                  <div className="flex flex-col gap-1 flex-1 min-w-0">
                    <div className="text-[15px] text-amber-100">
                      {"\u201c"}{line.words}{"\u201d"}
                    </div>
                    <div className="text-[13px] text-amber-200/70">
                      {formatTime(line.start)} · {line.breaks.join(" · ")}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPlay(line.start, line.end)}
                    className="px-3 py-1.5 rounded-md text-[15px] font-medium bg-white/10 text-amber-100 hover:bg-white/20 transition-colors"
                  >
                    ▶ Play
                  </button>
                  <button
                    type="button"
                    onClick={() => guard(() => onUse(line))}
                    className="px-3 py-1.5 rounded-md text-[15px] font-medium bg-sys-blue text-white hover:bg-sys-blue/90 transition-colors"
                  >
                    Use as opening
                  </button>
                </div>
              )}
            </RuleGate>
          ))}
        </div>
      )}

      {closest.length > 0 && (
        <div className="text-[13px] text-amber-200/70">
          The app can&apos;t tell voices apart, so check it is the customer speaking.
        </div>
      )}
    </div>
  );
}

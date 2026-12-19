"use client";

import type { Closest } from "@/lib/coach/closestLine";
import { RuleGate } from "./RuleGate";

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function labelFor(part: "Why" | "Proof" | "Ending"): string {
  if (part === "Why") {
    return "How it works";
  }
  if (part === "Proof") {
    return "Proof";
  }
  return "Ending";
}

function rulePart(part: "Why" | "Proof" | "Ending"): string {
  if (part === "Why") {
    return "How it works";
  }
  if (part === "Proof") {
    return "Proof";
  }
  return "Ending";
}

export default function MissingPartNote(props: {
  items: { part: "Why" | "Proof" | "Ending"; closest: Closest }[];
  onPlay: (start: number, end: number) => void;
  onAdd: (part: "Why" | "Proof" | "Ending", line: Closest) => void;
}) {
  const { items, onPlay, onAdd } = props;

  if (items.length === 0) {
    return null;
  }

  return (
    <div
      data-testid="coach-missing-note"
      onClick={(e) => e.stopPropagation()}
      className="bg-amber-500/10 border border-amber-500/40 rounded-lg p-4 flex flex-col gap-3"
    >
      {items.map((item, index) => (
        <RuleGate
          key={index}
          part={rulePart(item.part)}
          words={item.closest.words}
          start={item.closest.start}
          end={item.closest.end}
          judged={[]}
        >
          {(guard) => (
            <div
              data-testid="coach-missing-line"
              className="flex flex-wrap items-center gap-2"
            >
              <div className="flex flex-col gap-1 flex-1 min-w-0">
                <div className="text-[15px] font-medium text-amber-100">
                  Missing: {labelFor(item.part)}. Closest line:
                </div>
                <div className="text-[15px] text-amber-100">
                  {"\u201c"}{item.closest.words}{"\u201d"}
                </div>
                <div className="text-[13px] text-amber-200/70">
                  {formatTime(item.closest.start)}
                  {item.closest.lacks ? ` · ${item.closest.lacks}` : ""}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onPlay(item.closest.start, item.closest.end)}
                className="px-3 py-1.5 rounded-md text-[15px] font-medium bg-white/10 text-amber-100 hover:bg-white/20 transition-colors"
              >
                ▶ Play
              </button>
              <button
                type="button"
                onClick={() => guard(() => onAdd(item.part, item.closest))}
                className="px-3 py-1.5 rounded-md text-[15px] font-medium bg-sys-blue text-white hover:bg-sys-blue/90 transition-colors"
              >
                Add to video
              </button>
            </div>
          )}
        </RuleGate>
      ))}
    </div>
  );
}

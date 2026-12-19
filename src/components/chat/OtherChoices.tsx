"use client";

import type { Choice } from "@/lib/coach/sectionChoices";
import { RuleGate } from "./RuleGate";

export function OtherChoices({ choices, playing, disabled, onPlay, onUse, onEdit, added, onToggle, part, judged }: { choices: Choice[]; playing: number | null; disabled: boolean; onPlay: (i: number) => void; onUse: (i: number) => void; onEdit: (i: number) => void; added?: boolean[]; onToggle?: (i: number) => void; part: string; judged?: { start: number; end: number }[] }) {
  if (choices.length === 0) return null;

  return (
    <div data-testid="coach-choices" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} className="rounded-[10px] bg-black/25 p-2.5 flex flex-col gap-1.5">
      <div className="text-[13px] text-coach-mute">Other choices</div>
      {choices.map((choice, i) => (
        <RuleGate
          key={i}
          part={part}
          words={choice.words}
          start={choice.start}
          end={choice.end}
          judged={judged}
        >
          {(guard) => (
            <div data-testid="coach-choice" onClick={() => !disabled && onEdit(i)} className="flex items-start gap-2 text-[14px] cursor-pointer hover:bg-white/5">
              {onToggle && (
                <button
                  type="button"
                  data-testid="coach-choice-add"
                  disabled={disabled}
                  aria-pressed={!!added?.[i]}
                  title={added?.[i] ? "Take it out of your reel" : "Add this clip to your reel"}
                  aria-label={added?.[i] ? "Take it out of your reel" : "Add this clip to your reel"}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (added?.[i]) {
                      onToggle(i);
                    } else {
                      guard(() => onToggle(i));
                    }
                  }}
                  className="w-4 h-4 rounded-full border-2 border-red-500 shrink-0 mt-0.5 flex items-center justify-center"
                >
                  {added?.[i] && <div className="w-2 h-2 rounded-full bg-red-500" />}
                </button>
              )}
              <div className="flex-1">
                <div className="text-[14px]">&quot;{choice.words}&quot;</div>
                {choice.note !== "" && (
                  <div className="text-coach-warn text-[13px]">{choice.note}</div>
                )}
              </div>
              <div className="text-[13px] text-coach-mute whitespace-nowrap">
                {Math.round(choice.end - choice.start)} s
              </div>
              <button
                type="button"
                data-testid="coach-choice-play"
                aria-label="Play this choice"
                disabled={disabled}
                onClick={(e) => { e.stopPropagation(); onPlay(i); }}
                className="text-[14px] text-coach-mute hover:text-white"
              >
                {playing === i ? "■ Stop" : "▶ Play"}
              </button>
              <button
                type="button"
                data-testid="coach-choice-edit"
                disabled={disabled}
                onClick={(e) => { e.stopPropagation(); onEdit(i); }}
                className="text-[14px] text-coach-mute hover:text-white"
              >
                Edit
              </button>
              <button
                type="button"
                data-testid="coach-choice-use"
                disabled={disabled}
                onClick={(e) => {
                  e.stopPropagation();
                  guard(() => onUse(i));
                }}
                className="text-[14px] text-coach-mute hover:text-white"
              >
                Use
              </button>
            </div>
          )}
        </RuleGate>
      ))}
    </div>
  );
}

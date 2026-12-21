"use client";

import type { Choice } from "@/lib/coach/sectionChoices";
import { warningTagLabels } from "@/lib/coach/popupLayout";
import { RuleGate } from "./RuleGate";

export function OtherChoices({ choices, playing, disabled, onPlay, onUse, onEdit, added, onToggle, part, judged, layout = "panel" }: { choices: Choice[]; playing: number | null; disabled: boolean; onPlay: (i: number) => void; onUse: (i: number) => void; onEdit: (i: number) => void; added?: boolean[]; onToggle?: (i: number) => void; part: string; judged?: { start: number; end: number }[]; layout?: "panel" | "popup" }) {
  if (choices.length === 0) return null;

  if (layout === "popup") {
    return (
      <div data-testid="coach-choices" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} className="flex flex-col gap-2.5">
        <div className="text-[14px] font-semibold text-white">Other choices</div>
        <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#242426] overflow-hidden">
          {choices.map((choice, i) => (
            <RuleGate
              key={i}
              part={part}
              words={choice.words}
              start={choice.start}
              end={choice.end}
              judged={judged}
              hideWarning
              overlay
              className="block"
            >
              {(guard, broken) => {
                const tags = warningTagLabels(broken);
                return (
                  <div data-testid="coach-choice" className="flex flex-col gap-1.5 px-3 py-2 hover:bg-white/5">
                    <div className="flex items-center gap-2.5">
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
                          className="min-h-[32px] min-w-[32px] h-8 w-8 shrink-0 flex items-center justify-center rounded-full hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sys-blue"
                        >
                          <span className="w-4 h-4 rounded-full border-2 border-red-500 flex items-center justify-center">
                            {added?.[i] && <div className="w-2 h-2 rounded-full bg-red-500" />}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="coach-choice-play"
                        aria-label={playing === i ? "Stop playing this choice" : "Play this choice"}
                        disabled={disabled}
                        onClick={(e) => {
                          e.stopPropagation();
                          onPlay(i);
                        }}
                        className="min-h-[32px] min-w-[32px] h-8 w-8 shrink-0 rounded-full bg-white/10 text-white text-xs flex items-center justify-center hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sys-blue"
                      >
                        {playing === i ? "\u25a0" : "\u25b6"}
                      </button>
                      <div className="min-w-0 flex-1 truncate text-[13px] text-white" title={choice.words}>
                        &ldquo;{choice.words}&rdquo;
                      </div>
                      <div className="text-[12px] text-coach-mute whitespace-nowrap shrink-0">
                        {Math.round(choice.end - choice.start)} s
                      </div>
                      <button
                        type="button"
                        data-testid="coach-choice-edit"
                        disabled={disabled}
                        onClick={(e) => {
                          e.stopPropagation();
                          onEdit(i);
                        }}
                        className="min-h-[32px] px-2.5 rounded-lg text-[13px] text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sys-blue shrink-0"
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
                        className="min-h-[32px] px-3 rounded-lg bg-sys-blue text-[13px] font-medium text-white hover:bg-sys-blue/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white shrink-0"
                      >
                        Use
                      </button>
                    </div>
                    {(tags.length > 0 || choice.note !== "") && (
                      <div className={`flex flex-wrap gap-1.5 ${onToggle ? "pl-[84px]" : "pl-[42px]"}`}>
                        {tags.map((w) => (
                          <span
                            key={w}
                            data-testid="coach-choice-warning"
                            className="inline-flex items-center rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-200"
                          >
                            {"\u26a0"} {w}
                          </span>
                        ))}
                        {choice.note !== "" && (
                          <span className="inline-flex items-center rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-200">
                            {choice.note}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              }}
            </RuleGate>
          ))}
        </div>
      </div>
    );
  }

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

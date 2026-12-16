"use client";

import type { Choice } from "@/lib/coach/sectionChoices";

export function OtherChoices({ choices, playing, disabled, onPlay, onUse }: { choices: Choice[]; playing: number | null; disabled: boolean; onPlay: (i: number) => void; onUse: (i: number) => void }) {
  if (choices.length === 0) return null;

  return (
    <div data-testid="coach-choices" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} className="rounded-[10px] bg-black/25 p-2.5 flex flex-col gap-1.5">
      <div className="text-[11px] text-coach-mute">Other choices</div>
      {choices.map((choice, i) => (
        <div key={i} data-testid="coach-choice" className="flex items-start gap-2 text-[13px]">
          <div className="flex-1">
            <div className="text-[13px]">&quot;{choice.words}&quot;</div>
            {choice.note !== "" && (
              <div className="text-coach-warn text-[11px]">{choice.note}</div>
            )}
          </div>
          <div className="text-[11px] text-coach-mute whitespace-nowrap">
            {Math.round(choice.end - choice.start)} s
          </div>
          <button
            type="button"
            data-testid="coach-choice-play"
            aria-label="Play this choice"
            disabled={disabled}
            onClick={() => onPlay(i)}
            className="text-[11px] px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 disabled:opacity-50"
          >
            {playing === i ? "■" : "▶"}
          </button>
          <button
            type="button"
            data-testid="coach-choice-use"
            disabled={disabled}
            onClick={() => onUse(i)}
            className="text-[11px] px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 disabled:opacity-50"
          >
            Use
          </button>
        </div>
      ))}
    </div>
  );
}

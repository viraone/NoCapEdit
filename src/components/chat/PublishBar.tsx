"use client";

import { Check, ArrowRight } from "lucide-react";
import { GLOW_GREEN } from "@/components/chat/CoverActions";
import type { PublishStepKey } from "@/lib/coach/publishProgress";

interface PublishBarProps {
  states: ReturnType<typeof import("@/lib/coach/publishProgress").publishStates>;
  onPick: (key: PublishStepKey) => void;
  left?: string[];
  postedText?: string;
}

export function PublishBar({ states, onPick, left, postedText }: PublishBarProps) {
  const prep = states.filter((s) => s.key !== "send");
  const doneCount = prep.filter((s) => s.done).length;
  const nextUp = prep.find((s) => !s.done);

  return (
    <div className="flex flex-wrap items-stretch gap-1.5 text-[14px]">
      <span className="hidden h-px w-3 bg-coach-line" />
      {states.map((state, i) => (
        <span key={state.key} className="flex flex-1 items-center gap-1.5">
          {i > 0 && <span className="hidden h-px w-3 bg-coach-line" />}
          <button
            type="button"
            data-publish-step={state.key}
            aria-current={state.active ? "step" : undefined}
            onClick={() => onPick(state.key)}
            className={
              "flex flex-1 flex-col items-center gap-2 rounded-xl px-2 py-3 text-[13px] transition-colors " +
              (state.active
                ? "bg-[#1c2c4d] font-medium text-white"
                : state.done
                  ? "text-sys-green"
                  : "text-coach-mute")
            }
          >
            <span className={"flex h-9 w-9 items-center justify-center rounded-full text-[15px] font-medium " + (state.done ? "bg-sys-green/20 text-sys-green" : state.active ? "bg-white text-coach-bg" : "bg-white/10 text-coach-mute")}>
              {state.done ? <Check size={18} /> : state.number}
            </span>
            <span>{state.label}</span>
          </button>
        </span>
      ))}
      {prep.length > 0 && (
        <div data-publish-summary className={"w-full rounded-xl px-4 py-3 text-[14px] " + (postedText ? "bg-sys-green/15 text-sys-green" : left ? (left.length > 0 ? "bg-white/5 text-white" : "bg-sys-green/15 text-sys-green") : (nextUp ? "bg-white/5 text-white" : "bg-sys-green/15 text-sys-green"))}>
          {postedText ? (
            <span className="font-medium">✓ {postedText}</span>
          ) : left ? (
            left.length > 0 ? (
              <>
                <span className="font-medium">{left.length === 1 ? "1 thing left" : `${left.length} things left`}</span>
                <span className="text-coach-mute"> · {left.join(" · ")}</span>
              </>
            ) : (
              <span className="font-medium">Ready to send</span>
            )
          ) : nextUp ? (
            <>
              <span className="font-medium">Almost ready</span>
              <span className="text-coach-mute"> · {doneCount} of {prep.length} done · next: {nextUp.label}</span>
            </>
          ) : (
            <span className="font-medium">Ready to send</span>
          )}
        </div>
      )}
    </div>
  );
}

export function NextStepButton({ label, onClick, done }: { label: string; onClick: () => void; done?: boolean }) {
  return (
    <button
      type="button"
      data-publish-next
      onClick={onClick}
      className={
        "ml-auto flex min-h-11 w-fit items-center gap-2 rounded-[14px] px-4 text-[14px] font-semibold transition hover:brightness-110 active:scale-[0.99]" +
        (done ? "" : " border border-coach-edge bg-coach-raise text-white hover:border-white/40")
      }
      style={done ? GLOW_GREEN : undefined}
      {...(done ? { "data-next-done": true } : {})}
    >
      {done && <Check size={16} strokeWidth={2.5} />}
      {label}
      <ArrowRight size={16} />
    </button>
  );
}

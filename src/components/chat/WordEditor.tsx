"use client";

import { useState } from "react";
import type { WordState } from "@/lib/coach/wordCuts";

export function WordEditor(props: {
  states: WordState[];
  marks: { before: string[][]; changed: (string | null)[]; tail: string[] };
  cuts: { start: number; end: number }[];
  seconds: number;
  canUndo: boolean;
  disabled?: boolean;
  layout?: "panel" | "popup";
  onTakeOut: (i: number) => void;
  onStartAt: (i: number) => void;
  onPutBack: (i: number) => void;
  onHear: (i: number) => void;
  onUndo: () => void;
}) {
  const layout = props.layout ?? "panel";
  const [selected, setSelected] = useState<number | null>(null);

  const handleSelect = (i: number) => {
    setSelected(i);
  };

  const handleTakeOut = (i: number) => {
    props.onTakeOut(i);
    setSelected(null);
  };

  const handlePutBack = (i: number) => {
    props.onPutBack(i);
    setSelected(null);
  };

  const handleStartAt = (i: number) => {
    props.onStartAt(i);
    setSelected(null);
  };

  const hasUnclean = props.states.some((s) => !s.clean);

  if (layout === "popup") {
    return (
      <div data-testid="coach-words" className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <span className="text-[14px] font-semibold text-white mr-2">Trim by word</span>
            <span className="text-[12px] text-coach-mute">Tap a word to start there or take it out. Dashed words run together.</span>
          </div>
          {props.canUndo && (
            <button
              type="button"
              data-testid="coach-word-undo"
              disabled={props.disabled}
              onClick={props.onUndo}
              className="min-h-[32px] px-2.5 rounded-lg text-[13px] font-medium text-sys-blue hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sys-blue"
            >
              Undo
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5 items-center rounded-xl border border-white/10 bg-[#242426] p-3">
          {props.states.map((state, i) => {
            const isSelected = selected === i;
            const isRemoved = state.removed;
            const isClean = state.clean;
            const changed = props.marks.changed[i];
            const beforeChips = props.marks.before[i] || [];

            let cutChip: string | null = null;
            if (i > 0) {
              const prev = props.states[i - 1];
              if (!prev.removed && !isRemoved) {
                const prevMid = (prev.word.start + prev.word.end) / 2;
                const currMid = (state.word.start + state.word.end) / 2;
                const cut = props.cuts.find((c) => {
                  const cutMid = (c.start + c.end) / 2;
                  return cutMid > prevMid && cutMid < currMid;
                });
                if (cut) {
                  const len = cut.end - cut.start;
                  cutChip = `✂ ${len.toFixed(1)} s`;
                }
              }
            }

            let stateClasses = "";
            if (isRemoved) {
              stateClasses = "line-through opacity-50 border-white/10 bg-transparent text-coach-mute";
            } else if (isSelected) {
              stateClasses = `border-sys-blue bg-sys-blue/25 ${changed ? "text-amber-400" : "text-white"}`;
            } else if (!isClean) {
              stateClasses = `border-dashed border-white/40 bg-white/[0.04] hover:bg-white/10 ${changed ? "text-amber-400" : "text-white"}`;
            } else {
              stateClasses = `border-white/15 bg-white/[0.06] hover:bg-white/15 ${changed ? "text-amber-400" : "text-white"}`;
            }

            return (
              <span key={i} className="flex items-center gap-1">
                {cutChip && (
                  <span className="text-xs text-coach-mute px-1">{cutChip}</span>
                )}
                {beforeChips.map((chip, j) => (
                  <span
                    key={`before-${j}`}
                    className="text-xs text-amber-500 bg-amber-500/10 px-1 rounded"
                    title="Heard, but not in the captions"
                  >
                    {chip}
                  </span>
                ))}
                <button
                  type="button"
                  data-testid={`coach-word-${i}`}
                  aria-pressed={isSelected}
                  onClick={() => handleSelect(i)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[13px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-sys-blue ${stateClasses}`}
                  title={
                    changed
                      ? `Heard: ${changed}`
                      : !isClean && !isRemoved
                      ? "Runs into the next word, so cutting it may click"
                      : undefined
                  }
                >
                  {state.word.text}
                </button>
              </span>
            );
          })}
          {props.marks.tail.map((chip, j) => (
            <span
              key={`tail-${j}`}
              className="text-xs text-amber-500 bg-amber-500/10 px-1 rounded"
              title="Heard, but not in the captions"
            >
              {chip}
            </span>
          ))}
        </div>

        {selected !== null && selected < props.states.length && (
          <div className="flex flex-wrap gap-2">
            {props.states[selected].removed ? (
              <button
                type="button"
                data-testid="coach-word-put"
                disabled={props.disabled}
                onClick={() => handlePutBack(selected)}
                className="min-h-[32px] px-3 py-1.5 rounded-lg text-[13px] font-medium bg-white/10 text-white hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sys-blue"
              >
                Put it back
              </button>
            ) : (
              <button
                type="button"
                data-testid="coach-word-take"
                disabled={props.disabled}
                onClick={() => handleTakeOut(selected)}
                className="min-h-[32px] px-3 py-1.5 rounded-lg text-[13px] font-medium bg-white/10 text-white hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sys-blue"
              >
                Take it out
              </button>
            )}
            {!props.states[selected].removed && selected !== 0 && (
              <button
                type="button"
                data-testid="coach-word-start"
                disabled={props.disabled}
                onClick={() => handleStartAt(selected)}
                className="min-h-[32px] px-3 py-1.5 rounded-lg text-[13px] font-medium bg-white/10 text-white hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sys-blue"
              >
                Start here
              </button>
            )}
            <button
              type="button"
              data-testid="coach-word-hear"
              disabled={props.disabled}
              onClick={() => props.onHear(selected)}
              className="min-h-[32px] px-3 py-1.5 rounded-lg text-[13px] font-medium bg-white/10 text-white hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sys-blue"
            >
              ▶ Hear the join
            </button>
          </div>
        )}

        <div className="text-[12px] text-coach-mute">
          {props.seconds.toFixed(1)} s opening
          {hasUnclean && " · Dashed words run together, so listen after cutting one."}
          {(props.marks.changed.some(Boolean) || props.marks.tail.length > 0 || props.marks.before.some((b) => b.length > 0)) && " · Amber shows what the coach heard where your captions differ."}
        </div>
      </div>
    );
  }

  return (
    <div data-testid="coach-words" className="flex flex-col gap-3 bg-coach-dark p-4 rounded-lg">
      <div className="flex items-center justify-between">
        <span className="text-sm text-coach-mute">Tap a word to start there or take it out</span>
        {props.canUndo && (
          <button
            type="button"
            data-testid="coach-word-undo"
            disabled={props.disabled}
            onClick={props.onUndo}
            className="text-sys-blue hover:underline text-sm"
          >
            Undo
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1 items-center">
        {props.states.map((state, i) => {
          const isSelected = selected === i;
          const isRemoved = state.removed;
          const isClean = state.clean;
          const changed = props.marks.changed[i];
          const beforeChips = props.marks.before[i] || [];

          let cutChip: string | null = null;
          if (i > 0) {
            const prev = props.states[i - 1];
            if (!prev.removed && !isRemoved) {
              const prevMid = (prev.word.start + prev.word.end) / 2;
              const currMid = (state.word.start + state.word.end) / 2;
              const cut = props.cuts.find((c) => {
                const cutMid = (c.start + c.end) / 2;
                return cutMid > prevMid && cutMid < currMid;
              });
              if (cut) {
                const len = cut.end - cut.start;
                cutChip = `✂ ${len.toFixed(1)} s`;
              }
            }
          }

          return (
            <span key={i} className="flex items-center gap-1">
              {cutChip && (
                <span className="text-xs text-coach-mute px-1">{cutChip}</span>
              )}
              {beforeChips.map((chip, j) => (
                <span
                  key={`before-${j}`}
                  className="text-xs text-amber-500 bg-amber-500/10 px-1 rounded"
                  title="Heard, but not in the captions"
                >
                  {chip}
                </span>
              ))}
              <button
                type="button"
                data-testid={`coach-word-${i}`}
                aria-pressed={isSelected}
                onClick={() => handleSelect(i)}
                className={`text-sm px-1 py-0.5 rounded transition-colors ${
                  isRemoved
                    ? "line-through text-coach-mute"
                    : !isClean
                    ? "underline decoration-dotted underline-offset-2"
                    : ""
                } ${changed ? "text-amber-500" : "text-white"} ${
                  isSelected ? "bg-white/10" : "hover:bg-white/5"
                }`}
                title={
                  changed
                    ? `Heard: ${changed}`
                    : !isClean && !isRemoved
                    ? "Runs into the next word, so cutting it may click"
                    : undefined
                }
              >
                {state.word.text}
              </button>
            </span>
          );
        })}
        {props.marks.tail.map((chip, j) => (
          <span
            key={`tail-${j}`}
            className="text-xs text-amber-500 bg-amber-500/10 px-1 rounded"
            title="Heard, but not in the captions"
          >
            {chip}
          </span>
        ))}
      </div>

      {selected !== null && selected < props.states.length && (
        <div className="flex flex-wrap gap-2">
          {props.states[selected].removed ? (
            <button
              type="button"
              data-testid="coach-word-put"
              disabled={props.disabled}
              onClick={() => handlePutBack(selected)}
              className="px-3 py-1.5 rounded-md text-sm font-medium bg-white/10 text-white hover:bg-white/20 transition-colors"
            >
              Put it back
            </button>
          ) : (
            <button
              type="button"
              data-testid="coach-word-take"
              disabled={props.disabled}
              onClick={() => handleTakeOut(selected)}
              className="px-3 py-1.5 rounded-md text-sm font-medium bg-white/10 text-white hover:bg-white/20 transition-colors"
            >
              Take it out
            </button>
          )}
          {!props.states[selected].removed && selected !== 0 && (
            <button
              type="button"
              data-testid="coach-word-start"
              disabled={props.disabled}
              onClick={() => handleStartAt(selected)}
              className="px-3 py-1.5 rounded-md text-sm font-medium bg-white/10 text-white hover:bg-white/20 transition-colors"
            >
              Start here
            </button>
          )}
          <button
            type="button"
            data-testid="coach-word-hear"
            disabled={props.disabled}
            onClick={() => props.onHear(selected)}
            className="px-3 py-1.5 rounded-md text-sm font-medium bg-white/10 text-white hover:bg-white/20 transition-colors"
          >
            ▶ Hear the join
          </button>
        </div>
      )}

      <div className="text-sm text-coach-mute">
        {props.seconds.toFixed(1)} s opening
        {hasUnclean && " · Dotted words run together, so listen after cutting one."}
        {(props.marks.changed.some(Boolean) || props.marks.tail.length > 0 || props.marks.before.some((b) => b.length > 0)) && " · Amber shows what the coach heard where your captions differ."}
      </div>
    </div>
  );
}

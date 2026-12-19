"use client";

import { useEffect, useRef } from "react";
import { Word, Span, wordsIn } from "@/lib/coach/editPiece";

interface Props {
  words: Word[];
  span: Span;
  disabledBefore: number;
  disabledAfter: number;
  onPick: (wordIndex: number) => void;
  onStep: (edge: "start" | "end", step: -1 | 1) => void;
}

const STEP = "rounded bg-sys-gray4 px-2 py-1 text-white hover:bg-sys-gray4/80";

export function WordPicker({ words, span, disabledBefore, disabledAfter, onPick, onStep }: Props) {
  const blockRef = useRef<HTMLDivElement>(null);
  const firstHighlightedRef = useRef<HTMLButtonElement>(null);
  const lastHighlightedRef = useRef<HTMLButtonElement>(null);
  const prevSpanRef = useRef<Span>(span);

  const inSection = new Set(wordsIn(words, span).map((w) => words.indexOf(w)));

  let firstIdx = words.findIndex((_, i) => inSection.has(i));
  let lastIdx = -1;
  for (let i = words.length - 1; i >= 0; i--) {
    if (inSection.has(i)) {
      lastIdx = i;
      break;
    }
  }
  if (firstIdx === -1) firstIdx = 0;
  if (lastIdx === -1) lastIdx = firstIdx;
  const startIdx = Math.max(0, firstIdx - 40);
  const endIdx = Math.min(words.length - 1, lastIdx + 40);

  useEffect(() => {
    const block = blockRef.current;
    if (!block) return;
    const prev = prevSpanRef.current;
    const onlyEndChanged = prev.start === span.start && prev.end !== span.end;
    const el = onlyEndChanged ? lastHighlightedRef.current : firstHighlightedRef.current;
    prevSpanRef.current = { start: span.start, end: span.end };
    if (!el) return;
    const blockRect = block.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    if (elRect.top < blockRect.top) {
      block.scrollTop += elRect.top - blockRect.top;
    } else if (elRect.bottom > blockRect.bottom) {
      block.scrollTop += elRect.bottom - blockRect.bottom;
    }
  }, [span.start, span.end]);

  return (
    <div className="text-[15px]">
      <div className="mb-1 text-[13px] text-label-3">Click a word to start or end there</div>
      <div
        ref={blockRef}
        data-testid="word-picker"
        className="max-h-[150px] overflow-y-auto rounded-lg bg-black/25 p-2.5 leading-relaxed"
      >
        {words.slice(startIdx, endIdx + 1).map((w, i) => {
          const idx = startIdx + i;
          const mid = (w.start + w.end) / 2;
          const highlighted = inSection.has(idx);
          const faded = mid < disabledBefore || mid > disabledAfter;
          return (
            <button
              key={idx}
              type="button"
              data-word={idx}
              ref={highlighted && idx === firstIdx ? firstHighlightedRef : highlighted && idx === lastIdx ? lastHighlightedRef : undefined}
              onClick={() => !faded && onPick(idx)}
              className={`mx-[1px] rounded px-[2px] ${
                highlighted ? "bg-[#3b82f6]/30 text-white" : "text-coach-mute"
              } ${faded ? "opacity-40 pointer-events-none" : "cursor-pointer"}`}
            >
              {w.text}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <span className="text-label-2">Start</span>
          <button type="button" data-testid="start-add" className={STEP} onClick={() => onStep("start", -1)}>+ word</button>
          <button type="button" data-testid="start-remove" className={STEP} onClick={() => onStep("start", 1)}>− word</button>
        </div>
        <div className="flex items-center gap-1">
          <span className="text-label-2">End</span>
          <button type="button" data-testid="end-remove" className={STEP} onClick={() => onStep("end", -1)}>− word</button>
          <button type="button" data-testid="end-add" className={STEP} onClick={() => onStep("end", 1)}>+ word</button>
        </div>
      </div>
    </div>
  );
}

import { Span, Word, limits, moveStart, moveEnd } from "./editPiece";

export type Draft = { spans: Span[]; history: Span[][] };

function cutsEqual(a: Span, b: Span): boolean {
  const ac = a.cuts ?? [];
  const bc = b.cuts ?? [];
  if (ac.length !== bc.length) return false;
  for (let i = 0; i < ac.length; i++) {
    if (Math.abs(ac[i].start - bc[i].start) >= 0.001 || Math.abs(ac[i].end - bc[i].end) >= 0.001) {
      return false;
    }
  }
  return true;
}

export function newDraft(spans: Span[]): Draft {
  return { spans: spans.map(s => ({ ...s, ...(s.cuts ? { cuts: [...s.cuts] } : {}) })), history: [] };
}

export function setSpan(draft: Draft, i: number, span: Span): Draft {
  const current = draft.spans[i];
  if (
    Math.abs(current.start - span.start) < 0.001 &&
    Math.abs(current.end - span.end) < 0.001 &&
    cutsEqual(current, span)
  ) {
    return draft;
  }
  const newSpans = draft.spans.map((s, idx) => (idx === i ? { ...span, ...(span.cuts ? { cuts: [...span.cuts] } : {}) } : { ...s, ...(s.cuts ? { cuts: [...s.cuts] } : {}) }));
  const newHistory = [...draft.history, draft.spans.map(s => ({ ...s, ...(s.cuts ? { cuts: [...s.cuts] } : {}) }))];
  if (newHistory.length > 50) {
    newHistory.shift();
  }
  return { spans: newSpans, history: newHistory };
}

export function undo(draft: Draft): Draft {
  if (draft.history.length === 0) {
    return draft;
  }
  const lastHistory = draft.history[draft.history.length - 1];
  const newHistory = draft.history.slice(0, -1);
  return { spans: lastHistory.map(s => ({ ...s, ...(s.cuts ? { cuts: [...s.cuts] } : {}) })), history: newHistory };
}

export function pickWord(
  words: Word[],
  spans: Span[],
  i: number,
  wordIndex: number,
  duration: number
): Span {
  const span = spans[i];
  const word = words[wordIndex];
  if (!word) return span;

  const { lo, hi } = limits(spans, i, duration);
  const mid = (word.start + word.end) / 2;

  if (mid < lo || mid > hi) {
    return span;
  }

  const sectionWords = words.filter(w => {
    const m = (w.start + w.end) / 2;
    return m >= span.start && m <= span.end;
  });

  if (sectionWords.length === 0) {
    // If no words in section, default to moving start? 
    // Spec says "inside, move whichever edge... is fewer words away".
    // If empty, distance is 0 for both? Or undefined.
    // Let's assume if empty, we can't really measure distance in words.
    // But pickWord implies clicking a word. If section is empty, mid is likely outside or edge case.
    // If mid is inside span but no words in span, it's a contradiction unless span is empty.
    // If span is empty, start == end. mid == start.
    // Let's handle empty section by moving start.
    return moveStart(words, span, word.start, lo);
  }

  const firstWord = sectionWords[0];
  const lastWord = sectionWords[sectionWords.length - 1];

  // Determine if word is before, after, or inside
  // "before the section" -> mid < span.start
  // "after the section" -> mid > span.end
  // "inside" -> span.start <= mid <= span.end

  if (mid < span.start) {
    return moveStart(words, span, word.start, lo);
  } else if (mid > span.end) {
    return moveEnd(words, span, word.end, hi);
  } else {
    // Inside
    // Find index of firstWord and lastWord in the global words array
    const firstIdx = words.indexOf(firstWord);
    const lastIdx = words.indexOf(lastWord);
    const clickedIdx = wordIndex;

    const distToStart = Math.abs(clickedIdx - firstIdx);
    const distToEnd = Math.abs(clickedIdx - lastIdx);

    if (distToStart < distToEnd) {
      return moveStart(words, span, word.start, lo);
    } else {
      // Tie: the end
      return moveEnd(words, span, word.end, hi);
    }
  }
}

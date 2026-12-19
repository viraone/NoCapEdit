import type { Span, Word } from "./editPiece";
import { addCut, removeCutAt } from "./spanParts";

export type WordState = {
  word: Word;
  removed: boolean;
  clean: boolean;
  cut: { start: number; end: number };
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function levelAt(levels: number[], t: number, perSecond: number): number {
  if (levels.length === 0) return 0;
  const idx = Math.floor(t * perSecond);
  if (idx < 0) return levels[0];
  if (idx >= levels.length) return levels[levels.length - 1];
  return levels[idx];
}

function quietNear(
  levels: number[],
  from: number,
  to: number,
  target: number,
  perSecond: number
): number {
  if (levels.length === 0) return target;
  if (to < from) {
    const tmp = from;
    from = to;
    to = tmp;
  }
  const startIdx = Math.max(0, Math.floor(from * perSecond));
  const endIdx = Math.min(levels.length - 1, Math.ceil(to * perSecond));
  if (startIdx > endIdx) return target;

  let smallest = Infinity;
  for (let i = startIdx; i <= endIdx; i++) {
    if (levels[i] < smallest) smallest = levels[i];
  }
  const threshold = smallest * 1.2;

  let bestIdx = startIdx;
  let bestDist = Infinity;
  for (let i = startIdx; i <= endIdx; i++) {
    if (levels[i] <= threshold) {
      const t = i / perSecond;
      const dist = Math.abs(t - target);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
  }
  return bestIdx / perSecond;
}

export function wordStates(
  words: Word[],
  piece: Span,
  levels: number[],
  perSecond = 50
): WordState[] {
  const result: WordState[] = [];
  const cuts = piece.cuts || [];

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const middle = (word.start + word.end) / 2;
    if (middle < piece.start || middle > piece.end) continue;

    const prev = words[i - 1];
    const next = words[i + 1];

    const removed = cuts.some(c => middle >= c.start && middle <= c.end);

    let cutStart: number;
    let cutEnd: number;

    if (levels.length === 0) {
      cutStart = word.start;
      cutEnd = word.end;
    } else {
      const prevStart = prev ? prev.start : piece.start;
      const nextStart = next ? next.start : piece.end;

      const fromStart = Math.max(
        word.start - 0.35,
        prevStart + 0.1,
        piece.start
      );
      const toStart = word.start + 0.1;
      cutStart = quietNear(levels, fromStart, toStart, word.start, perSecond);

      const fromEnd = word.end - 0.15;
      const toEnd = Math.min(
        word.end + 0.15,
        nextStart + 0.15,
        piece.end
      );
      cutEnd = quietNear(levels, fromEnd, toEnd, word.end, perSecond);
    }

    cutStart = clamp(cutStart, piece.start, piece.end);
    cutEnd = clamp(cutEnd, piece.start, piece.end);

    if (cutEnd - cutStart < 0.2) {
      cutEnd = Math.min(piece.end, cutStart + 0.2);
      if (cutEnd - cutStart < 0.2) {
        cutStart = Math.max(piece.start, cutEnd - 0.2);
      }
    }

    cutStart = round2(cutStart);
    cutEnd = round2(cutEnd);

    let clean = false;
    if (levels.length > 0) {
      const peakFrom = Math.max(0, Math.floor((word.start - 0.1) * perSecond));
      const peakTo = Math.min(levels.length - 1, Math.ceil(word.end * perSecond));
      let peak = 0;
      for (let k = peakFrom; k <= peakTo; k++) {
        if (levels[k] > peak) peak = levels[k];
      }

      const levelAtStart = levelAt(levels, cutStart, perSecond);
      const levelAtEnd = levelAt(levels, cutEnd, perSecond);

      const startClean =
        Math.abs(cutStart - piece.start) <= 0.02 ||
        levelAtStart <= peak * 0.25;
      const endClean =
        Math.abs(cutEnd - piece.end) <= 0.02 ||
        levelAtEnd <= peak * 0.25;

      clean = startClean && endClean;
    }

    result.push({
      word,
      removed,
      clean,
      cut: { start: cutStart, end: cutEnd },
    });
  }

  return result;
}

export function takeOut(piece: Span, s: WordState): Span {
  return addCut(piece, s.cut);
}

export function putBack(piece: Span, s: WordState): Span {
  const mid = (s.word.start + s.word.end) / 2;
  return removeCutAt(piece, mid);
}

export function startAt(piece: Span, s: WordState): Span {
  const newStart = s.cut.start;
  const result: Span = { start: newStart, end: piece.end };
  const cuts = piece.cuts || [];
  const newCuts: { start: number; end: number }[] = [];

  for (const c of cuts) {
    if (c.end > newStart) {
      const clippedStart = Math.max(c.start, newStart);
      newCuts.push({ start: clippedStart, end: c.end });
    }
  }

  if (newCuts.length > 0) {
    result.cuts = newCuts;
  }

  return result;
}

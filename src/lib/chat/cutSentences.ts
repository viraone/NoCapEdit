import type { PlanStep } from "@/lib/chat/wholeEdit";
import type { Word } from "@/lib/coach/editPiece";
import type { Span } from "@/lib/chat/reelRanges";
import { wholeSentenceParts, type SentenceOffer } from "@/lib/chat/wholeSentences";

export function isTimeCut(step: PlanStep): boolean {
  if (step.kind !== "change") {
    return false;
  }
  const rawType = step.raw.type;
  return rawType === "cut_time" || rawType === "cut_start";
}

function isTimeCutStep(step: PlanStep): boolean {
  if (step.kind !== "change") {
    return false;
  }
  const rawType = step.raw.type;
  return rawType === "cut_time" || rawType === "cut_start" || rawType === "keep_time";
}

function isWordSweep(step: PlanStep): boolean {
  const rawType = step.raw.type;
  return rawType === "cut_fillers" || rawType === "tighten_pauses";
}

export function timeCutsFirst<T extends PlanStep>(steps: readonly T[]): T[] {
  const firstSweep = steps.findIndex((s) => isWordSweep(s));
  if (firstSweep === -1) {
    return [...steps];
  }
  const timeCuts: T[] = [];
  const others: T[] = [];
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    if (i > firstSweep && isTimeCutStep(step)) {
      timeCuts.push(step);
    } else {
      others.push(step);
    }
  }
  if (timeCuts.length === 0) {
    return [...steps];
  }
  const result: T[] = [];
  let inserted = false;
  for (const step of others) {
    if (!inserted && isWordSweep(step)) {
      result.push(...timeCuts);
      inserted = true;
    }
    result.push(step);
  }
  return result;
}

export function timeCutRanges(steps: readonly PlanStep[]): Span[] {
  const ranges: Span[] = [];
  for (const step of steps) {
    if (step.kind !== "change") {
      continue;
    }
    if (!isTimeCut(step)) {
      continue;
    }
    const change = step.change;
    if (change.type === "cut_start") {
      ranges.push({ from: 0, to: change.seconds });
    } else if (change.type === "cut_words") {
      for (const r of change.ranges) {
        ranges.push({ from: r.from, to: r.to });
      }
    }
  }
  ranges.sort((a, b) => a.from - b.from);
  return ranges;
}

export function keptOutside(cuts: readonly Span[], total: number): Span[] {
  if (total <= 0) {
    return [];
  }
  const sorted = [...cuts].sort((a, b) => a.from - b.from);
  const merged: Span[] = [];
  for (const c of sorted) {
    if (c.to <= 0 || c.from >= total) {
      continue;
    }
    const from = Math.max(0, c.from);
    const to = Math.min(total, c.to);
    if (merged.length > 0 && from <= merged[merged.length - 1].to) {
      merged[merged.length - 1].to = Math.max(merged[merged.length - 1].to, to);
    } else {
      merged.push({ from, to });
    }
  }
  const kept: Span[] = [];
  let cursor = 0;
  for (const m of merged) {
    if (m.from > cursor) {
      kept.push({ from: cursor, to: m.from });
    }
    cursor = Math.max(cursor, m.to);
  }
  if (cursor < total) {
    kept.push({ from: cursor, to: total });
  }
  return kept.filter((k) => k.to - k.from >= 0.2);
}

function wordsBetween(words: Word[], a: number, b: number): string {
  const mid = (w: Word) => (w.start + w.end) / 2;
  const between = words.filter((w) => mid(w) >= a && mid(w) < b);
  if (between.length === 0) {
    return "";
  }
  const texts = between.map((w) => w.text);
  if (texts.length > 8) {
    return texts.slice(0, 8).join(" ") + "…";
  }
  return texts.join(" ");
}

export function cutSentenceOffer(
  cuts: readonly Span[],
  words: Word[],
  total: number,
  clock: (t: number) => string
): SentenceOffer {
  const kept = keptOutside(cuts, total);
  const offer = wholeSentenceParts(kept, words, clock, 5);
  const notes: string[] = [];
  const len = Math.min(kept.length, offer.parts.length);
  for (let i = 0; i < len; i++) {
    const k = kept[i];
    const o = offer.parts[i];
    if (o.from < k.from - 0.05) {
      const q = wordsBetween(words, o.from, k.from);
      if (q) {
        notes.push(`The cut takes the start off a sentence: “${q}”.`);
      }
    } else if (o.from > k.from + 0.05) {
      const q = wordsBetween(words, k.from, o.from);
      if (q) {
        notes.push(`The cut leaves the end of a sentence behind: “${q}”.`);
      }
    }
    if (o.to > k.to + 0.05) {
      const q = wordsBetween(words, k.to, o.to);
      if (q) {
        notes.push(`The cut takes the end off a sentence: “${q}”.`);
      }
    } else if (o.to < k.to - 0.05) {
      const q = wordsBetween(words, o.to, k.to);
      if (q) {
        notes.push(`The cut leaves the start of a sentence behind: “${q}”.`);
      }
    }
  }
  if (notes.length > 0) notes.push(...offer.notes.filter((n) => n.includes("no sentence")));
  if (notes.length === 0 && offer.notes.length > 0) {
    return { parts: offer.parts, changed: offer.changed, notes: offer.notes };
  }
  return { parts: offer.parts, changed: offer.changed, notes };
}

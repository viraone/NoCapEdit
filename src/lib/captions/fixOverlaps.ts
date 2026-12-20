import type { CaptionCue, WordTiming } from "@/lib/models/project";

const EPS = 0.001;
const MIN_DUR = 0.5;
const MIN_LEN = 0.1;

function overlaps(a: CaptionCue, b: CaptionCue): boolean {
  if (a.anchor != null || b.anchor != null) return false;
  return a.end > b.start + EPS;
}

function clampWords(words: WordTiming[] | undefined, start: number, end: number): WordTiming[] | undefined {
  if (!words) return words;
  return words.map((w) => ({
    ...w,
    start: Math.min(Math.max(w.start, start), end),
    end: Math.min(Math.max(w.end, start), end),
  }));
}

export function countOverlaps(cues: CaptionCue[]): number {
  const sorted = [...cues].sort((x, y) => x.start - y.start);
  let count = 0;
  for (let i = 0; i < sorted.length - 1; i++) {
    if (overlaps(sorted[i], sorted[i + 1])) count++;
  }
  return count;
}

export function fixOverlaps(cues: CaptionCue[]): CaptionCue[] {
  const sorted = [...cues].sort((x, y) => x.start - y.start);
  const result: CaptionCue[] = sorted.map((c) => c);
  for (let i = 0; i < result.length - 1; i++) {
    const a = result[i];
    const b = result[i + 1];
    if (!overlaps(a, b)) continue;

    let cut = b.start;
    if (cut - a.start < MIN_DUR) {
      cut = Math.min(a.start + MIN_DUR, a.end, b.end - MIN_DUR);
      if (cut < b.start) cut = b.start;
    }
    if (cut < a.start + MIN_LEN) cut = a.start + MIN_LEN;
    let newBEnd = b.end;
    if (newBEnd < cut + MIN_LEN) newBEnd = cut + MIN_LEN;

    const newAEnd = cut;
    const newBStart = cut;

    const aChanged = a.end !== newAEnd;
    const bChanged = b.start !== newBStart || b.end !== newBEnd;

    if (aChanged) {
      result[i] = {
        ...a,
        end: newAEnd,
        words: clampWords(a.words, a.start, newAEnd),
      };
    }
    if (bChanged) {
      result[i + 1] = {
        ...b,
        start: newBStart,
        end: newBEnd,
        words: clampWords(b.words, newBStart, newBEnd),
      };
    }
  }
  return result;
}

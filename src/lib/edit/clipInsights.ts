import type { CaptionCue } from "@/lib/models/project";

export interface HeardWord {
  text: string;
  start: number;
  end: number;
}

/** Words spoken inside [from,to) (word midpoint inside) that no caption shows: the midpoint is not inside any cue (cue.start - 0.05 <= mid <= cue.end + 0.05). Sorted by start. */
export function uncaptionedWords(words: HeardWord[], cues: CaptionCue[], from: number, to: number): HeardWord[] {
  const out: HeardWord[] = [];
  for (const w of words) {
    const mid = (w.start + w.end) / 2;
    if (mid < from || mid >= to) continue;
    const covered = cues.some((c) => c.start - 0.05 <= mid && mid <= c.end + 0.05);
    if (!covered) out.push(w);
  }
  out.sort((a, b) => a.start - b.start);
  return out;
}

export interface ClipEdges {
  /** Word that starts before `from` and ends after `from` (more than 0.03 s on each side): cut in half at the clip's start. null if none. */
  cutAtStart: HeardWord | null;
  /** Same at `to`. */
  cutAtEnd: HeardWord | null;
  /** First word inside the clip is not the start of a sentence: the word before it (last word with end <= first inside word's start) has no ending . ? or ! (a closing quote or bracket after it is fine). null when no word is inside the clip or there is no word before it. */
  startsMidSentence: boolean | null;
  /** Last word inside the clip does not end with . ? or ! (closing quote/bracket after is fine). null when no word is inside. */
  endsMidSentence: boolean | null;
}

function endsSentence(text: string): boolean {
  const trimmed = text.replace(/[\s"'’”»)\]}]+$/g, "");
  return /[.?!]$/.test(trimmed);
}

/** "Inside the clip" = midpoint in [from,to). words are sorted by start. */
export function clipEdges(words: HeardWord[], from: number, to: number): ClipEdges {
  let cutAtStart: HeardWord | null = null;
  let cutAtEnd: HeardWord | null = null;
  let firstInside: HeardWord | null = null;
  let lastInside: HeardWord | null = null;
  let wordBeforeFirst: HeardWord | null = null;

  for (const w of words) {
    const mid = (w.start + w.end) / 2;
    const inside = mid >= from && mid < to;
    if (inside) {
      if (!firstInside) firstInside = w;
      lastInside = w;
    }
    if (w.start < from && w.end > from && from - w.start > 0.03 && w.end - from > 0.03) {
      cutAtStart = w;
    }
    if (w.start < to && w.end > to && to - w.start > 0.03 && w.end - to > 0.03) {
      cutAtEnd = w;
    }
    if (w.end <= (firstInside?.start ?? Infinity)) {
      wordBeforeFirst = w;
    }
  }

  let startsMidSentence: boolean | null = null;
  if (firstInside) {
    if (wordBeforeFirst) {
      startsMidSentence = !endsSentence(wordBeforeFirst.text);
    } else {
      startsMidSentence = null;
    }
  }

  let endsMidSentence: boolean | null = null;
  if (lastInside) {
    endsMidSentence = !endsSentence(lastInside.text);
  }

  return { cutAtStart, cutAtEnd, startsMidSentence, endsMidSentence };
}

/** Levels are 0..1 loudness values. silent = peak < 0.03. */
export function summarizeLevels(levels: number[]): { peak: number; mean: number; silent: boolean } {
  if (levels.length === 0) return { peak: 0, mean: 0, silent: true };
  let peak = 0;
  let sum = 0;
  for (const v of levels) {
    if (v > peak) peak = v;
    sum += v;
  }
  const mean = sum / levels.length;
  return { peak, mean, silent: peak < 0.03 };
}

/**
 * Loudness of a clip's own sound as `bins` values 0..1, from a stored peak array (Uint8Array, 0..255, `perSecond` values per second of source) between source seconds inPoint and outPoint: bin i covers an equal slice; its value is the maximum peak in the slice divided by 255. Out-of-range indexes count as 0. Returns [] when bins < 1 or outPoint <= inPoint.
 */
export function clipOwnLevels(peaks: Uint8Array, perSecond: number, inPoint: number, outPoint: number, bins: number): number[] {
  if (bins < 1 || outPoint <= inPoint) return [];
  const out: number[] = [];
  const span = outPoint - inPoint;
  for (let i = 0; i < bins; i++) {
    const sliceStart = inPoint + (span * i) / bins;
    const sliceEnd = inPoint + (span * (i + 1)) / bins;
    const lo = Math.floor(sliceStart * perSecond);
    const hi = Math.ceil(sliceEnd * perSecond);
    let max = 0;
    for (let j = lo; j < hi; j++) {
      if (j >= 0 && j < peaks.length && peaks[j] > max) max = peaks[j];
    }
    out.push(max / 255);
  }
  return out;
}

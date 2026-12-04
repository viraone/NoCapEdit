import type { CaptionCue, WordTiming } from "@/lib/models/project";
import { regroupCues } from "@/lib/speech/captionBuilder";

/** Normalise a word's text for comparison: lowercase, keep only letters, digits and apostrophes. */
function norm(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "");
}

function sameText(a: string, b: string): boolean {
  const na = norm(a);
  const nb = norm(b);
  return na.length > 0 && na === nb;
}

/**
 * Drops replayed windows from raw recogniser output (in the order received, never sorted).
 * When time jumps back, the tail of kept words that the incoming words repeat is removed
 * (keeping the later copy) if enough of it is repeated; real repeats are left alone.
 */
export function dropReplayedWords<T extends WordTiming>(words: T[]): T[] {
  const kept: T[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const last = kept[kept.length - 1];
    if (last && w.start < last.start - 0.2) {
      let tailStart = kept.length;
      while (tailStart > 0 && kept[tailStart - 1].start >= w.start - 0.2) tailStart--;
      const tail = kept.slice(tailStart);
      const incoming = words.slice(i, i + tail.length + 3);
      let saidAgain = 0;
      for (const t of tail) {
        if (incoming.some((x) => sameText(x.text, t.text) && Math.abs(x.start - t.start) <= 0.7)) saidAgain++;
      }
      if (saidAgain >= Math.min(3, Math.ceil(tail.length / 2))) kept.length = tailStart;
    }
    kept.push(w);
  }
  return kept;
}

function isIntact(cue: CaptionCue): boolean {
  if (!cue.words?.length) return false;
  const joined = cue.words.map((w) => w.text).join(" ").replace(/\s+/g, " ").trim();
  return joined === cue.text.replace(/\s+/g, " ").trim();
}

/**
 * Repairs saved captions where two copies of the same words are now sorted together by
 * time. Twins (a word overlapping an earlier same-text word) are removed in stretches of
 * 3+; the cues that lose words are regrouped together. Returns the input array itself
 * when nothing is removed.
 */
export function removeDoubledWords(
  cues: CaptionCue[],
  group: (words: WordTiming[]) => CaptionCue[],
): { cues: CaptionCue[]; removed: number } {
  const intact = cues.filter(isIntact);
  const allWords: WordTiming[] = [];
  for (const c of intact) allWords.push(...c.words!);
  allWords.sort((a, b) => a.start - b.start);

  const twin = new Set<WordTiming>();
  const nonTwin: WordTiming[] = [];
  for (const w of allWords) {
    let isTwin = false;
    for (let i = nonTwin.length - 1; i >= 0; i--) {
      const e = nonTwin[i];
      if (e.start < w.start - 0.7) break;
      if (sameText(e.text, w.text) && Math.min(e.end, w.end) - w.start > 0.001) {
        isTwin = true;
        break;
      }
    }
    if (isTwin) twin.add(w);
    else nonTwin.push(w);
  }

  const twins = allWords.filter((w) => twin.has(w));
  const toRemove = new Set<WordTiming>();
  let stretch: WordTiming[] = [];
  const flush = () => {
    if (stretch.length >= 3) for (const t of stretch) toRemove.add(t);
    stretch = [];
  };
  for (const t of twins) {
    if (stretch.length && t.start - stretch[stretch.length - 1].start > 2.5) flush();
    stretch.push(t);
  }
  flush();

  if (!toRemove.size) return { cues, removed: 0 };

  const sorted = [...cues].sort((a, b) => a.start - b.start);
  const result: CaptionCue[] = [];
  let i = 0;
  while (i < sorted.length) {
    const cue = sorted[i];
    if (!isIntact(cue) || !cue.words!.some((w) => toRemove.has(w))) {
      result.push(cue);
      i++;
      continue;
    }
    let j = i;
    while (j < sorted.length && isIntact(sorted[j]) && sorted[j].words!.some((w) => toRemove.has(w))) j++;
    const run = sorted.slice(i, j);
    const runEnd = Math.max(...run.map((c) => c.end));
    const rebuilt: CaptionCue[] = [];
    for (const c of run) {
      const remaining = c.words!.filter((w) => !toRemove.has(w));
      if (!remaining.length) continue;
      rebuilt.push({ ...c, words: remaining, text: remaining.map((w) => w.text).join(" ") });
    }
    const grouped = regroupCues(rebuilt, group);
    for (const c of grouped) if (c.end > runEnd) c.end = runEnd;
    result.push(...grouped);
    i = j;
  }

  return { cues: result.sort((a, b) => a.start - b.start), removed: toRemove.size };
}

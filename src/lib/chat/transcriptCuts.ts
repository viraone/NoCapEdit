import type { VideoProject } from "@/lib/models/project";

export interface Range {
  from: number;
  to: number;
}

export interface SpokenWord {
  text: string;
  norm: string;
  start: number;
  end: number;
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9']/g, "");
}

export function wordList(project: VideoProject): SpokenWord[] {
  const words: SpokenWord[] = [];
  const cues = [...project.cues].sort((a, b) => a.start - b.start);

  for (const cue of cues) {
    if (cue.words && cue.words.length > 0) {
      for (const w of cue.words) {
        const norm = normalize(w.text);
        if (norm) {
          words.push({ text: w.text, norm, start: w.start, end: w.end });
        }
      }
    } else {
      const parts = cue.text.split(/\s+/).filter((p) => p.length > 0);
      if (parts.length === 0) continue;
      const step = (cue.end - cue.start) / parts.length;
      for (let i = 0; i < parts.length; i++) {
        const norm = normalize(parts[i]);
        if (norm) {
          const start = cue.start + i * step;
          const end = start + step;
          words.push({ text: parts[i], norm, start, end });
        }
      }
    }
  }

  return words.sort((a, b) => a.start - b.start);
}

export function findPhraseRanges(project: VideoProject, phrase: string): Range[] {
  const phraseWords = phrase.split(/\s+/).filter((p) => p.length > 0).map(normalize).filter((n) => n.length > 0);
  if (phraseWords.length === 0) return [];

  const words = wordList(project);
  const ranges: Range[] = [];
  let i = 0;

  while (i <= words.length - phraseWords.length) {
    let match = true;
    for (let j = 0; j < phraseWords.length; j++) {
      if (words[i + j].norm !== phraseWords[j]) {
        match = false;
        break;
      }
    }
    if (match) {
      const first = words[i];
      const last = words[i + phraseWords.length - 1];
      ranges.push({
        from: Math.max(0, first.start - 0.02),
        to: last.end + 0.02,
      });
      i += phraseWords.length;
    } else {
      i++;
    }
  }

  return ranges;
}

export function fillerRanges(
  project: VideoProject,
  fillers: string[] = ["um", "umm", "uh", "uhh", "er", "erm", "ah", "hmm"]
): Range[] {
  const fillerSet = new Set(fillers.map(normalize));
  const words = wordList(project);
  const ranges: Range[] = [];

  for (const w of words) {
    if (fillerSet.has(w.norm)) {
      const from = Math.max(0, w.start - 0.02);
      const to = Math.max(w.end + 0.02, from + 0.2);
      ranges.push({ from, to });
    }
  }

  return ranges;
}

export function pauseRanges(project: VideoProject, longerThan = 0.8, keep = 0.3): Range[] {
  const words = wordList(project);
  const ranges: Range[] = [];

  for (let i = 0; i < words.length - 1; i++) {
    const prev = words[i];
    const next = words[i + 1];
    const gap = next.start - prev.end;
    if (gap > longerThan) {
      ranges.push({
        from: prev.end + keep / 2,
        to: next.start - keep / 2,
      });
    }
  }

  return ranges;
}

export function mergeRanges(ranges: Range[], gap = 0.05): Range[] {
  if (ranges.length === 0) return [];
  const sorted = [...ranges].sort((a, b) => a.from - b.from);
  const merged: Range[] = [];

  let current = { ...sorted[0] };
  for (let i = 1; i < sorted.length; i++) {
    const next = sorted[i];
    if (next.from <= current.to + gap) {
      current.to = Math.max(current.to, next.to);
    } else {
      merged.push(current);
      current = { ...next };
    }
  }
  merged.push(current);

  return merged;
}

export function totalLength(ranges: Range[]): number {
  return ranges.reduce((sum, r) => sum + (r.to - r.from), 0);
}

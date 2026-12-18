import type { CaptionCue } from "@/lib/models/project";

export interface SourceWord {
  text: string;
  from: number;
  to: number;
}

export function clipWords(
  cues: CaptionCue[],
  clipStart: number,
  clip: { inPoint: number; outPoint: number; speed: number }
): SourceWord[] {
  const timelineEnd = clipStart + (clip.outPoint - clip.inPoint) / clip.speed;
  const words: SourceWord[] = [];

  for (const cue of cues) {
    if (!cue.words) continue;
    for (const w of cue.words) {
      const mid = (w.start + w.end) / 2;
      if (mid >= clipStart && mid <= timelineEnd) {
        const from = clip.inPoint + (w.start - clipStart) * clip.speed;
        const to = clip.inPoint + (w.end - clipStart) * clip.speed;
        words.push({ text: w.text, from, to });
      }
    }
  }

  words.sort((a, b) => a.from - b.from);
  return words;
}

export function safeEdge(
  time: number,
  edge: "in" | "out",
  words: SourceWord[],
  original: number,
  reach = 0.2
): { time: number; cuts: string | null } {
  const isOutward =
    (edge === "in" && time < original) || (edge === "out" && time > original);

  if (isOutward) {
    return { time, cuts: null };
  }

  let bestCandidate: number | null = null;
  let bestDist = Infinity;

  for (const word of words) {
    let candidate: number;
    if (edge === "out") {
      candidate = word.to + 0.03;
      candidate = Math.min(candidate, original);
    } else {
      candidate = word.from - 0.03;
      candidate = Math.max(candidate, original);
    }

    const dist = Math.abs(candidate - time);
    if (dist < bestDist) {
      bestDist = dist;
      bestCandidate = candidate;
    }
  }

  if (bestCandidate !== null && bestDist <= reach) {
    return { time: bestCandidate, cuts: null };
  }

  let cuts: string | null = null;
  for (const word of words) {
    if (word.from < time && time < word.to) {
      cuts = word.text;
      break;
    }
  }

  return { time, cuts };
}

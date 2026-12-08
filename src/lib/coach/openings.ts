export type OpeningInput = {
  duration: number;
  cues: { start: number; end: number; text: string }[];
  laughs: { start: number; end: number; score: number }[] | null;
  loudness: number[] | null; step: number;
  noLaughs?: boolean;
};
export type Opening = { id: "words" | "laugh" | "loud"; name: string; why: string; kind: "cut" | "teaser"; from: number; to: number };

function fmt(t: number): string {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

export function openingIdeas(i: OpeningInput): Opening[] {
  const out: Opening[] = [];
  const short = i.duration < 8;

  // words
  if (i.cues.length > 0) {
    let s = Infinity;
    for (const c of i.cues) {
      if (c.start < s) s = c.start;
    }
    if (s > 1.5) {
      const from = 0;
      const to = s - 0.2;
      const secs = Math.round((to - from) * 10) / 10;
      out.push({
        id: "words",
        name: "Start on the first words",
        why: `Cuts the ${secs} s before anyone speaks.`,
        kind: "cut",
        from: round2(from),
        to: round2(to),
      });
    }
  }

  if (short) return out;

  // laugh
  let laughIdea: Opening | null = null;
  if (!i.noLaughs && i.laughs && i.laughs.length > 0) {
    let best: { start: number; end: number; score: number } | null = null;
    let bestVal = -Infinity;
    for (const l of i.laughs) {
      if (l.start >= 4) {
        const val = (l.end - l.start) * l.score;
        if (val > bestVal) {
          bestVal = val;
          best = l;
        }
      }
    }
    if (best) {
      let from = Math.max(0, best.start - 3.5);
      const to = Math.min(i.duration, best.start + 1.2);
      if (i.cues.length > 0) {
        for (const c of i.cues) {
          if (c.start >= from - 1 && c.start <= from + 1) {
            from = c.start;
            break;
          }
        }
      }
      laughIdea = {
        id: "laugh",
        name: "Open on the biggest laugh",
        why: `Plays the laugh at ${fmt(best.start)} first, then starts the show.`,
        kind: "teaser",
        from: round2(from),
        to: round2(to),
      };
      out.push(laughIdea);
    }
  }

  // loud
  if (i.loudness && i.loudness.length > 0) {
    const step = i.step;
    const bins = Math.floor(3 / step);
    if (bins >= 1) {
      let overallSum = 0;
      for (const v of i.loudness) overallSum += v;
      const overallMean = overallSum / i.loudness.length;

      let bestStart = -1;
      let bestMean = -Infinity;
      const maxStartBin = i.loudness.length - bins;
      for (let b = 0; b <= maxStartBin; b++) {
        const startT = b * step;
        if (startT < 4) continue;
        const endT = startT + 3;
        if (endT > i.duration) continue;
        let sum = 0;
        for (let k = 0; k < bins; k++) sum += i.loudness[b + k];
        const mean = sum / bins;
        if (mean > bestMean) {
          bestMean = mean;
          bestStart = startT;
        }
      }

      if (bestStart >= 0 && bestMean >= 1.2 * overallMean) {
        if (!(laughIdea && Math.abs(bestStart - laughIdea.from) <= 5)) {
          out.push({
            id: "loud",
            name: "Open on the loudest moment",
            why: `Plays 3 loud seconds from ${fmt(bestStart)} first.`,
            kind: "teaser",
            from: round2(bestStart),
            to: round2(bestStart + 3),
          });
        }
      }
    }
  }

  return out;
}

export function laughsAfter(o: Opening, laughStarts: number[] | null): number[] | null {
  if (laughStarts === null) return null;
  const result: number[] = [];
  if (o.kind === "cut") {
    for (const s of laughStarts) {
      if (s >= o.from && s < o.to) continue;
      if (s >= o.to) {
        result.push(s - (o.to - o.from));
      } else {
        result.push(s);
      }
    }
  } else {
    const shift = o.to - o.from;
    for (const s of laughStarts) {
      result.push(s + shift);
      if (s >= o.from && s < o.to) {
        result.push(s - o.from);
      }
    }
  }
  result.sort((a, b) => a - b);
  return result;
}

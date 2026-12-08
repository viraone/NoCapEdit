import { nearLaugh } from "./nearLaugh";

export type RiskInput = {
  duration: number;
  pieces: { start: number; end: number; still: boolean }[];
  cues: { start: number; end: number }[];
  loudness: number[] | null; step: number;
  laughs: number[] | null;
  laughter?: { start: number; end: number }[] | null;
};

export type Risk = { start: number; end: number; why: string; cutFrom: number; cutTo: number };

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function fmt1(n: number): string {
  return n.toFixed(1);
}

function clip(v: number, duration: number): number {
  if (v < 0) return 0;
  if (v > duration) return duration;
  return v;
}

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

function overlapLen(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  const start = Math.max(aStart, bStart);
  const end = Math.min(aEnd, bEnd);
  if (end <= start) return 0;
  return end - start;
}

export function swipeRisks(i: RiskInput): Risk[] {
  const duration = i.duration;
  const candidates: Risk[] = [];

  // A: Dead air
  if (i.loudness && i.loudness.length > 0 && i.step > 0) {
    const bins = i.loudness;
    let sum = 0;
    for (const b of bins) sum += b;
    const mean = sum / bins.length;
    const threshold = 0.3 * mean;

    let runStart = -1;
    for (let k = 0; k < bins.length; k++) {
      const isLow = bins[k] < threshold;
      if (isLow) {
        if (runStart === -1) runStart = k;
      } else {
        if (runStart !== -1) {
          const start = runStart * i.step;
          const end = (k) * i.step;
          const len = end - start;
          if (len >= 1.5) {
            let cueOverlap = false;
            for (const c of i.cues) {
              if (overlaps(start, end, c.start, c.end)) {
                cueOverlap = true;
                break;
              }
            }
            if (!cueOverlap && !nearLaugh(start, end, i.laughter)) {
              const cutFrom = start + 0.25;
              const cutTo = end - 0.25;
              if (cutTo - cutFrom >= 0.5) {
                candidates.push({
                  start: round2(start),
                  end: round2(end),
                  why: `Dead air for ${fmt1(len)} s`,
                  cutFrom: round2(cutFrom),
                  cutTo: round2(cutTo),
                });
              }
            }
          }
          runStart = -1;
        }
      }
    }
    // Handle run ending at the end of bins
    if (runStart !== -1) {
      const start = runStart * i.step;
      const end = bins.length * i.step;
      const len = end - start;
      if (len >= 1.5) {
        let cueOverlap = false;
        for (const c of i.cues) {
          if (overlaps(start, end, c.start, c.end)) {
            cueOverlap = true;
            break;
          }
        }
        if (!cueOverlap && !nearLaugh(start, end, i.laughter)) {
          const cutFrom = start + 0.25;
          const cutTo = end - 0.25;
          if (cutTo - cutFrom >= 0.5) {
            candidates.push({
              start: round2(start),
              end: round2(end),
              why: `Dead air for ${fmt1(len)} s`,
              cutFrom: round2(cutFrom),
              cutTo: round2(cutTo),
            });
          }
        }
      }
    }
  }

  // B: Still picture
  for (const p of i.pieces) {
    if (p.still) {
      const len = p.end - p.start;
      if (len > 3) {
        const cutFrom = p.start + 1.5;
        const cutTo = p.end;
        if (cutTo - cutFrom >= 0.5) {
          candidates.push({
            start: round2(p.start),
            end: round2(p.end),
            why: `A still picture for ${fmt1(len)} s`,
            cutFrom: round2(cutFrom),
            cutTo: round2(cutTo),
          });
        }
      }
    }
  }

  // C: Nobody talking
  if (i.cues.length > 0) {
    const sortedCues = [...i.cues].sort((a, b) => a.start - b.start);
    const gaps: { start: number; end: number }[] = [];

    // Before first cue
    if (sortedCues[0].start > 0) {
      gaps.push({ start: 0, end: sortedCues[0].start });
    }

    // Between cues
    for (let k = 0; k < sortedCues.length - 1; k++) {
      const curEnd = sortedCues[k].end;
      const nextStart = sortedCues[k + 1].start;
      if (nextStart > curEnd) {
        gaps.push({ start: curEnd, end: nextStart });
      }
    }

    // After last cue
    const lastEnd = sortedCues[sortedCues.length - 1].end;
    if (lastEnd < duration) {
      gaps.push({ start: lastEnd, end: duration });
    }

    for (const g of gaps) {
      const len = g.end - g.start;
      if (len >= 3) {
        let laughInGap = false;
        if (i.laughs) {
          for (const l of i.laughs) {
            if (l >= g.start && l < g.end) {
              laughInGap = true;
              break;
            }
          }
        }
        if (!laughInGap && !nearLaugh(g.start, g.end, i.laughter)) {
          const cutFrom = g.start + 0.5;
          const cutTo = g.end - 0.5;
          if (cutTo - cutFrom >= 0.5) {
            candidates.push({
              start: round2(g.start),
              end: round2(g.end),
              why: `Nobody talks for ${fmt1(len)} s`,
              cutFrom: round2(cutFrom),
              cutTo: round2(cutTo),
            });
          }
        }
      }
    }
  }

  // Clip everything to 0..duration
  for (const c of candidates) {
    c.start = round2(clip(c.start, duration));
    c.end = round2(clip(c.end, duration));
    c.cutFrom = round2(clip(c.cutFrom, duration));
    c.cutTo = round2(clip(c.cutTo, duration));
  }

  // Drop candidates whose cutTo - cutFrom < 0.5
  const filtered = candidates.filter(c => (c.cutTo - c.cutFrom) >= 0.5);

  // Sort by start
  filtered.sort((a, b) => a.start - b.start);

  // Overlap resolution: when two candidates overlap by more than half of the shorter one, keep only the one with the longer (cutTo - cutFrom)
  const result: Risk[] = [];
  for (const c of filtered) {
    let dropped = false;
    for (let k = 0; k < result.length; k++) {
      const r = result[k];
      const oLen = overlapLen(r.start, r.end, c.start, c.end);
      const shorterLen = Math.min(r.end - r.start, c.end - c.start);
      if (shorterLen > 0 && oLen > shorterLen / 2) {
        const rCutLen = r.cutTo - r.cutFrom;
        const cCutLen = c.cutTo - c.cutFrom;
        if (cCutLen > rCutLen) {
          result[k] = c;
        }
        dropped = true;
        break;
      }
    }
    if (!dropped) {
      result.push(c);
    }
  }

  // Sort by start again after potential replacements
  result.sort((a, b) => a.start - b.start);

  // Return at most 8
  return result.slice(0, 8);
}

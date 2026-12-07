export type Span = { from: number; to: number };
export type LaughSpan = { start: number; end: number; score: number };
export type Line = { start: number; end: number };

export function biggestLaughs(laughs: LaughSpan[], count: number): LaughSpan[] {
  const sorted = [...laughs].sort((a, b) => b.score - a.score);
  const chosen: LaughSpan[] = [];
  for (const laugh of sorted) {
    if (chosen.length >= count) break;
    const tooClose = chosen.some((c) => Math.abs(c.start - laugh.start) < 8);
    if (!tooClose) {
      chosen.push(laugh);
    }
  }
  return chosen.sort((a, b) => a.start - b.start);
}

export function laughWindow(laugh: LaughSpan, cues: Line[], total: number): Span {
  let from = laugh.start - 6;
  let to = laugh.end + 1;

  for (const cue of cues) {
    if (cue.start < from && from < cue.end) {
      from = cue.start;
    }
    if (cue.start < to && to < cue.end) {
      to = cue.end;
    }
  }

  from = Math.max(0, Math.min(total, from));
  to = Math.max(0, Math.min(total, to));

  return { from, to };
}

export function keepOnly(windows: Span[], total: number): Span[] {
  if (windows.length === 0) return [];

  const sorted = [...windows].sort((a, b) => a.from - b.from);
  const merged: Span[] = [];

  for (const w of sorted) {
    if (merged.length === 0) {
      merged.push({ ...w });
    } else {
      const last = merged[merged.length - 1];
      if (w.from <= last.to + 0.5) {
        last.to = Math.max(last.to, w.to);
      } else {
        merged.push({ ...w });
      }
    }
  }

  const cuts: Span[] = [];
  let current = 0;

  for (const w of merged) {
    if (w.from > current) {
      cuts.push({ from: current, to: w.from });
    }
    current = Math.max(current, w.to);
  }

  if (current < total) {
    cuts.push({ from: current, to: total });
  }

  return cuts.filter((c) => c.to - c.from >= 0.2);
}

export function fitWindow(
  total: number,
  seconds: number,
  laughs: LaughSpan[],
  cues: Line[],
  must: Line | null
): Span | null {
  if (total <= seconds) return null;
  if (must && must.end - must.start > seconds) return null;

  const starts = new Set<number>();
  starts.add(0);
  for (const cue of cues) {
    starts.add(cue.start);
  }
  for (const laugh of laughs) {
    const win = laughWindow(laugh, cues, total);
    starts.add(win.from);
  }

  let bestSpan: Span | null = null;
  let bestScore = -1;

  const sortedStarts = Array.from(starts).sort((a, b) => a - b);

  for (const s of sortedStarts) {
    if (s > total) continue;

    const clampedStart = Math.min(s, total - seconds);

    let end = -1;
    for (const cue of cues) {
      if (clampedStart < cue.end && cue.end <= clampedStart + seconds) {
        if (cue.end > end) {
          end = cue.end;
        }
      }
    }

    if (end === -1 || end - clampedStart < 0.6 * seconds) {
      end = Math.min(total, clampedStart + seconds);
    }

    if (must) {
      if (clampedStart > must.start || end < must.end) {
        continue;
      }
    }

    let score = 0;
    for (const laugh of laughs) {
      if (laugh.start >= clampedStart && laugh.end <= end) {
        score += laugh.score;
      }
    }

    if (score > bestScore || (score === bestScore && (!bestSpan || clampedStart < bestSpan.from))) {
      bestScore = score;
      bestSpan = { from: clampedStart, to: end };
    }
  }

  if (!bestSpan && must) {
    const s = Math.max(0, Math.min(must.start, total - seconds));
    const e = s + seconds;
    bestSpan = { from: s, to: e };
  }

  return bestSpan;
}

export function timeAfterCuts(t: number, cuts: Span[]): number | null {
  for (const cut of cuts) {
    if (t > cut.from && t < cut.to) {
      return null;
    }
  }

  let removed = 0;
  for (const cut of cuts) {
    if (cut.to <= t) {
      removed += cut.to - cut.from;
    }
  }

  return t - removed;
}

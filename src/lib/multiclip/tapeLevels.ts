import type { Range } from "./shotRules";

export function dbToGain(db: number): number {
  return 10 ** (db / 20);
}

export function powerDb(meanSquare: number): number {
  return 10 * Math.log10(Math.max(meanSquare, 1e-12));
}

export function gatedLevelDb(blockMeanSquares: number[]): number {
  if (blockMeanSquares.length === 0) return -100;

  let maxDb = -Infinity;
  for (const ms of blockMeanSquares) {
    const db = powerDb(ms);
    if (db > maxDb) maxDb = db;
  }

  let sum = 0;
  let count = 0;
  for (const ms of blockMeanSquares) {
    if (powerDb(ms) >= maxDb - 30) {
      sum += ms;
      count++;
    }
  }

  return powerDb(sum / count);
}

export function gainDbFor(
  levelDb: number,
  targetDb: number,
  maxBoostDb = 24,
  maxCutDb = 24
): number {
  const raw = targetDb - levelDb;
  return Math.max(-maxCutDb, Math.min(maxBoostDb, raw));
}

export function softLimit(x: number): number {
  const a = Math.abs(x);
  if (a <= 0.6) return x;
  return Math.sign(x) * (0.6 + 0.19 * Math.tanh((a - 0.6) / 0.19));
}

export function laughEnvelope(
  ranges: Range[],
  fadeSeconds: number
): (t: number) => number {
  if (ranges.length === 0) return () => 0;

  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  const merged: Range[] = [];
  for (const r of sorted) {
    const last = merged[merged.length - 1];
    if (last && r.start <= last.end) {
      last.end = Math.max(last.end, r.end);
    } else {
      merged.push({ start: r.start, end: r.end });
    }
  }

  return (t: number) => {
    if (merged.length === 0) return 0;

    let lo = 0;
    let hi = merged.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (merged[mid].end < t) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }

    let best = 0;
    for (let i = Math.max(0, lo - 1); i <= Math.min(merged.length - 1, lo + 1); i++) {
      const r = merged[i];
      if (t >= r.start && t <= r.end) {
        return 1;
      }
      const dist = t < r.start ? r.start - t : t - r.end;
      if (fadeSeconds <= 0) {
        if (dist === 0) best = Math.max(best, 1);
      } else {
        const gain = 1 - dist / fadeSeconds;
        if (gain > best) best = gain;
      }
    }

    return Math.max(0, best);
  };
}

export type Part = { start: number; end: number };
export const EDGE = 0.25;  // seconds looked at from each edge
export const RATE = 60;    // frames per second sampled
export type EdgeWindow = { index: number; side: "head" | "tail"; from: number; to: number; times: number[] };

export function edgeWindows(parts: Part[]): EdgeWindow[] {
  const windows: EdgeWindow[] = [];
  const N = Math.round(EDGE * RATE); // 12

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (part.end - part.start < 0.8) continue;

    // Head window
    const prevEnd = i > 0 ? parts[i - 1].end : -Infinity;
    if (part.start - prevEnd >= 0.05) {
      const from = part.start + 0.001;
      const to = from + N / RATE;
      const times: number[] = [];
      for (let j = 0; j < N; j++) {
        times.push(from + j / RATE);
      }
      windows.push({ index: i, side: "head", from, to, times });
    }

    // Tail window
    const nextStart = i < parts.length - 1 ? parts[i + 1].start : Infinity;
    if (nextStart - part.end >= 0.05) {
      const from = part.end - 0.002 - (N - 1) / RATE;
      const to = from + N / RATE;
      const times: number[] = [];
      for (let j = 0; j < N; j++) {
        times.push(from + j / RATE);
      }
      windows.push({ index: i, side: "tail", from, to, times });
    }
  }

  return windows;
}

export function changesIn(diffs: number[]): number[] {
  if (diffs.length === 0) return [];

  const sorted = [...diffs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];

  const result: number[] = [];
  for (let i = 0; i < diffs.length; i++) {
    if (diffs[i] > 0.12 && diffs[i] > 3 * median) {
      result.push(i);
    }
  }
  return result;
}

export function trimParts(
  parts: Part[],
  found: { index: number; side: "head" | "tail"; times: number[]; changes: number[] }[]
): { parts: Part[]; count: number } {
  const newParts: Part[] = parts.map(p => ({ ...p }));
  let count = 0;

  for (const f of found) {
    if (f.changes.length === 0) continue;

    const part = newParts[f.index];
    const originalStart = part.start;
    const originalEnd = part.end;

    if (f.side === "head") {
      const lastChange = f.changes[f.changes.length - 1];
      const newStart = f.times[lastChange + 1];
      if (newStart !== undefined && originalEnd - newStart >= 0.5) {
        part.start = newStart;
        count++;
      }
    } else {
      const firstChange = f.changes[0];
      const newEnd = f.times[firstChange];
      if (newEnd !== undefined && newEnd - originalStart >= 0.5) {
        part.end = newEnd;
        count++;
      }
    }
  }

  return { parts: newParts, count };
}

export const BEFORE_CUT = 0.055;
export const INTO_CUT = 0.008;

export function fitShots(start: number, end: number, cuts: number[]): { start: number; end: number }[] {
  let filtered = cuts.filter((c) => c > start && c < end).sort((a, b) => a - b);

  while (filtered.length > 0 && filtered[0] - start <= 0.3) {
    start = filtered[0] - INTO_CUT;
    filtered = filtered.slice(1);
  }

  while (filtered.length > 0 && end - filtered[filtered.length - 1] <= 0.6) {
    end = filtered[filtered.length - 1] - BEFORE_CUT;
    filtered = filtered.slice(0, -1);
  }

  const kept: number[] = [];
  let prev = start;
  for (const c of filtered) {
    if (c - prev < 0.3) continue;
    if (end - c < 0.3) continue;
    kept.push(c);
    prev = c;
  }

  const segments: { start: number; end: number }[] = [];
  let segStart = start;
  for (const c of kept) {
    segments.push({ start: segStart, end: c - BEFORE_CUT });
    segStart = c - INTO_CUT;
  }
  segments.push({ start: segStart, end });
  return segments;
}

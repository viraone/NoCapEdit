import type { Range } from "./shotRules";

export interface Slot {
  start: number;
  end: number;
  slot: number;
}

export function baseSchedule(
  span: Range,
  mainSeconds: number,
  varietySeconds: number,
  varietyCount: number,
  minSeconds = 5
): Slot[] {
  if (span.end <= span.start) return [];
  if (varietyCount <= 0) {
    return [{ start: span.start, end: span.end, slot: -1 }];
  }

  const slots: Slot[] = [];
  let t = span.start;
  let k = 0;

  while (t < span.end) {
    const mainEnd = Math.min(t + mainSeconds, span.end);
    slots.push({ start: t, end: mainEnd, slot: -1 });
    t = mainEnd;

    if (t < span.end) {
      const varietyEnd = Math.min(t + varietySeconds, span.end);
      slots.push({ start: t, end: varietyEnd, slot: k % varietyCount });
      t = varietyEnd;
      k++;
    }
  }

  if (slots.length >= 2) {
    const last = slots[slots.length - 1];
    if (last.end - last.start < minSeconds) {
      slots.pop();
      const prev = slots[slots.length - 1];
      prev.end = span.end;
    }
  }

  return slots;
}

export function overlayLaughs(slots: Slot[], laughs: Range[], minSeconds = 6): Slot[] {
  if (slots.length === 0) return [];

  const total = { start: slots[0].start, end: slots[slots.length - 1].end };

  const clamped = laughs
    .map((l) => ({
      start: Math.max(l.start, total.start),
      end: Math.min(l.end, total.end),
    }))
    .filter((l) => l.end - l.start >= minSeconds)
    .sort((a, b) => a.start - b.start);

  const merged: Range[] = [];
  for (const l of clamped) {
    if (merged.length > 0 && l.start <= merged[merged.length - 1].end) {
      merged[merged.length - 1].end = Math.max(merged[merged.length - 1].end, l.end);
    } else {
      merged.push({ start: l.start, end: l.end });
    }
  }

  const boundaries: number[] = [];
  for (const s of slots) {
    boundaries.push(s.start, s.end);
  }
  for (const l of merged) {
    boundaries.push(l.start, l.end);
  }
  boundaries.sort((a, b) => a - b);

  const uniqueBoundaries: number[] = [];
  for (const b of boundaries) {
    if (uniqueBoundaries.length === 0 || b !== uniqueBoundaries[uniqueBoundaries.length - 1]) {
      uniqueBoundaries.push(b);
    }
  }

  const intervals: Slot[] = [];
  for (let i = 0; i < uniqueBoundaries.length - 1; i++) {
    const a = uniqueBoundaries[i];
    const b = uniqueBoundaries[i + 1];
    if (b - a <= 0.0001) continue;

    const mid = (a + b) / 2;
    let value: number;

    const inLaugh = merged.find((l) => l.start <= mid && mid < l.end);
    if (inLaugh) {
      value = -2;
    } else {
      const inSlot = slots.find((s) => s.start <= mid && mid < s.end);
      value = inSlot ? inSlot.slot : -1;
    }

    if (intervals.length > 0 && intervals[intervals.length - 1].slot === value) {
      intervals[intervals.length - 1].end = b;
    } else {
      intervals.push({ start: a, end: b, slot: value });
    }
  }

  return intervals;
}

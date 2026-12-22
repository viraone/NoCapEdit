import { type Span } from "@/lib/chat/reelRanges";

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

function mergeEarlier(earlier: Span[]): Span[] {
  const sorted = [...earlier].sort((a, b) => a.from - b.from);
  const merged: Span[] = [];
  for (const c of sorted) {
    if (merged.length === 0) {
      merged.push({ from: c.from, to: c.to });
    } else {
      const last = merged[merged.length - 1];
      if (c.from <= last.to) {
        last.to = Math.max(last.to, c.to);
      } else {
        merged.push({ from: c.from, to: c.to });
      }
    }
  }
  return merged;
}

function pos(t: number, merged: Span[]): number {
  let removed = 0;
  for (const c of merged) {
    if (t >= c.to) {
      removed += c.to - c.from;
    } else if (t > c.from) {
      removed += t - c.from;
    }
  }
  return t - removed;
}

export function shiftForEarlierCuts(ranges: Span[], earlier: Span[]): Span[] {
  const merged = mergeEarlier(earlier);
  const result: Span[] = [];
  for (const r of ranges) {
    const from = round2(pos(r.from, merged));
    const to = round2(pos(r.to, merged));
    if (to - from >= 0.2) {
      result.push({ from, to });
    }
  }
  return result;
}

const DROP_TYPES = new Set([
  "keep_time",
  "fit_length",
  "keep_laughs",
  "cut_time",
  "cut_start",
]);

const REFUSAL =
  "The parts you listed decide what stays, so I left out the other cuts to a time or a length.";

export function settleKeepTime(raw: unknown[]): { raw: unknown[]; refused: string[] } {
  const hasKeepTime = raw.some(
    (item) =>
      typeof item === "object" &&
      item !== null &&
      (item as { type?: unknown }).type === "keep_time"
  );

  if (!hasKeepTime) {
    return { raw, refused: [] };
  }

  let keepTimeSeen = false;
  let dropped = false;
  const result: unknown[] = [];

  for (const item of raw) {
    const isObject = typeof item === "object" && item !== null;
    const type = isObject ? (item as { type?: unknown }).type : undefined;

    if (isObject && type === "keep_time") {
      if (keepTimeSeen) {
        dropped = true;
        continue;
      }
      keepTimeSeen = true;
      result.push(item);
      continue;
    }

    if (isObject && typeof type === "string" && DROP_TYPES.has(type)) {
      dropped = true;
      continue;
    }

    result.push(item);
  }

  return { raw: result, refused: dropped ? [REFUSAL] : [] };
}

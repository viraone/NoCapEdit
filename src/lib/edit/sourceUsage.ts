import type { Clip } from "@/lib/models/project";

export interface Range {
  start: number;
  end: number;
}

export interface SourceUsage {
  assetId: string;
  /** Source file length: the `duration` of the first clip with this assetId (0 if none). */
  length: number;
  /** Merged ranges [inPoint,outPoint] of every clip that uses this assetId, sorted, overlapping or touching ranges merged. */
  used: Range[];
  /** Gaps in [0,length] not covered by `used` that are at least minGap seconds long, sorted. */
  unused: Range[];
  /** Total length of `used`. */
  usedSeconds: number;
}

/**
 * How much of a source file the project's clips actually use.
 * Ranges with outPoint <= inPoint are ignored. Every range is clamped to [0,length].
 * If no clip has the assetId: length 0, empty arrays, usedSeconds 0.
 */
export function sourceUsage(clips: Clip[], assetId: string, minGap = 5): SourceUsage {
  const matching = clips.filter((c) => c.assetId === assetId);
  if (matching.length === 0) {
    return { assetId, length: 0, used: [], unused: [], usedSeconds: 0 };
  }

  const length = matching[0].duration;

  const raw: Range[] = [];
  for (const c of matching) {
    if (c.outPoint <= c.inPoint) continue;
    const start = Math.max(0, Math.min(c.inPoint, length));
    const end = Math.max(0, Math.min(c.outPoint, length));
    if (end > start) raw.push({ start, end });
  }

  raw.sort((a, b) => a.start - b.start);

  const used: Range[] = [];
  for (const r of raw) {
    const last = used[used.length - 1];
    if (last && r.start <= last.end) {
      if (r.end > last.end) last.end = r.end;
    } else {
      used.push({ start: r.start, end: r.end });
    }
  }

  let usedSeconds = 0;
  for (const r of used) usedSeconds += r.end - r.start;

  const unused: Range[] = [];
  let cursor = 0;
  for (const r of used) {
    if (r.start - cursor >= minGap) unused.push({ start: cursor, end: r.start });
    cursor = r.end;
  }
  if (length - cursor >= minGap) unused.push({ start: cursor, end: length });

  return { assetId, length, used, unused, usedSeconds };
}

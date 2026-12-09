import type { Performer, PictureJob } from "./pictureReport";

export interface Range {
  start: number;
  end: number;
}

export interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Shot {
  start: number;
  end: number;
  clipId: string;
  job: PictureJob;
  crop: Crop | null;
  uncovered?: boolean;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function coverage(
  id: string,
  offsets: Record<string, number>,
  durations: Record<string, number>
): Range | null {
  const start = offsets[id];
  const dur = durations[id];
  if (start === undefined || dur === undefined || dur <= 0) return null;
  return { start, end: start + dur };
}

export function covers(range: Range | null, start: number, end: number): boolean {
  if (range === null) return false;
  return range.start <= start + 0.001 && range.end >= end - 0.001;
}

export function cropAround(performer: Performer, zoom = 2): Crop {
  const z = Math.max(1, zoom);
  const w = 1 / z;
  const h = 1 / z;
  const cx = performer.x;
  const cy = performer.top + performer.height * 0.4;
  const x = clamp(cx - w / 2, 0, 1 - w);
  const y = clamp(cy - h / 2, 0, 1 - h);
  return { x, y, w, h };
}

export function soundClip(
  clipIds: string[],
  offsets: Record<string, number>,
  durations: Record<string, number>
): string | null {
  let bestId: string | null = null;
  let bestLen = -1;
  for (const id of clipIds) {
    const r = coverage(id, offsets, durations);
    if (r === null) continue;
    const len = r.end - r.start;
    if (len > bestLen) {
      bestLen = len;
      bestId = id;
    }
  }
  return bestId;
}

export function sameCrop(a: Crop | null, b: Crop | null): boolean {
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  return (
    Math.abs(a.x - b.x) < 0.0001 &&
    Math.abs(a.y - b.y) < 0.0001 &&
    Math.abs(a.w - b.w) < 0.0001 &&
    Math.abs(a.h - b.h) < 0.0001
  );
}

export function mergeShots(shots: Shot[]): Shot[] {
  const kept: Shot[] = [];
  for (const shot of shots) {
    if (shot.end - shot.start < 0.01) continue;
    const prev = kept[kept.length - 1];
    if (
      prev &&
      Math.abs(prev.end - shot.start) < 0.01 &&
      prev.clipId === shot.clipId &&
      prev.job === shot.job &&
      sameCrop(prev.crop, shot.crop)
    ) {
      const merged: Shot = {
        ...prev,
        end: Math.max(prev.end, shot.end),
      };
      if (prev.uncovered || shot.uncovered) {
        merged.uncovered = true;
      } else {
        delete merged.uncovered;
      }
      kept[kept.length - 1] = merged;
    } else {
      kept.push({ ...shot });
    }
  }
  return kept;
}

export function absorbShort(
  shots: Shot[],
  minSeconds: number,
  canShow: (clipId: string, start: number, end: number) => boolean
): Shot[] {
  const out = shots.map((shot) => ({ ...shot }));
  for (let i = 0; i < out.length; i++) {
    const shot = out[i];
    if (out.length < 2 || shot.uncovered || shot.end - shot.start >= minSeconds) continue;
    const prev = out[i - 1];
    const next = out[i + 1];
    if (prev && !prev.uncovered && canShow(prev.clipId, prev.start, shot.end)) {
      out[i - 1] = { ...prev, end: shot.end };
      out.splice(i, 1);
      i--;
    } else if (next && !next.uncovered && canShow(next.clipId, shot.start, next.end)) {
      out[i + 1] = { ...next, start: shot.start };
      out.splice(i, 1);
      i--;
    }
  }
  return mergeShots(out);
}


import type { Clip, UpperClip } from "@/lib/models/project";
import type { ClipLayout } from "@/lib/models/timeline";

/** Output duration of the upper clip after trimming and speed, never negative. */
export function upperLength(c: Clip): number {
  if (c.speed <= 0) return 0;
  const d = (c.outPoint - c.inPoint) / c.speed;
  return Number.isFinite(d) ? Math.max(0, d) : 0;
}

export function makeUpper(clip: Clip): UpperClip {
  return { clip, start: 0 };
}

/** The part of the upper layer that lies inside the project timeline [0, total]. */
export function upperRange(u: UpperClip | null | undefined, total: number): { start: number; end: number } | null {
  if (!u) return null;
  const start = Math.max(0, u.start);
  const end = Math.min(total, u.start + upperLength(u.clip));
  if (end <= start) return null;
  return { start, end };
}

/** Whether the upper layer is visible at project time t. */
export function upperActiveAt(u: UpperClip | null | undefined, total: number, t: number): boolean {
  const r = upperRange(u, total);
  if (!r) return false;
  return t >= r.start && t < r.end;
}

/** Project time -> source (file) time inside the upper clip, clamped to its in/out points. */
export function upperSourceTime(u: UpperClip, t: number): number {
  const s = u.clip.inPoint + (t - u.start) * u.clip.speed;
  return Math.min(u.clip.outPoint, Math.max(u.clip.inPoint, s));
}

/** A ClipLayout-shaped view of the upper clip (index -1, no transitions). */
export function upperLayout(u: UpperClip): ClipLayout {
  return {
    clip: u.clip,
    index: -1,
    start: u.start,
    end: u.start + upperLength(u.clip),
    duration: upperLength(u.clip),
    transitionIn: 0,
    transitionOut: 0,
  };
}

/** The part of layer 2 that shows inside the export segment [segStart, segEnd]. */
export function upperSegmentSlice(
  u: UpperClip | null | undefined,
  total: number,
  segStart: number,
  segEnd: number,
): { clip: Clip; offset: number } | null {
  if (!u) return null;
  const r = upperRange(u, total);
  if (!r) return null;
  const visStart = Math.max(r.start, segStart);
  const visEnd = Math.min(r.end, segEnd);
  if (visEnd - visStart <= 0.001) return null;
  const offset = visStart - segStart;
  const clip = structuredClone(u.clip);
  const inPoint = upperSourceTime(u, visStart);
  clip.inPoint = inPoint;
  clip.outPoint = Math.min(u.clip.outPoint, inPoint + (visEnd - visStart) * u.clip.speed);
  return { clip, offset };
}

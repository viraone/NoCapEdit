import { uid } from "@/lib/utils/id";
import type { Clip, UpperClip } from "@/lib/models/project";
import type { ClipLayout } from "@/lib/models/timeline";

/** Output duration of the upper clip after trimming and speed, never negative. */
export function upperLength(c: Clip): number {
  if (c.speed <= 0) return 0;
  const d = (c.outPoint - c.inPoint) / c.speed;
  return Number.isFinite(d) ? Math.max(0, d) : 0;
}

/**
 * A copy of `u` starting at Math.max(0, start). Footage never grows: the new
 * length is min(old length, max(0, end - start)); when shorter, the clip's
 * outPoint is trimmed to inPoint + length * speed. The input is never mutated.
 */
export function retimeUpper(u: UpperClip, start: number, end: number): UpperClip {
  const newStart = Math.max(0, start);
  const oldLength = upperLength(u.clip);
  const newLength = Math.min(oldLength, Math.max(0, end - start));
  if (newLength >= oldLength) {
    return { ...u, start: newStart };
  }
  const clip = { ...u.clip, outPoint: u.clip.inPoint + newLength * u.clip.speed };
  return { ...u, clip, start: newStart };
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

/** Pieces sorted by their timeline start. Empty array for null/undefined. */
export function sortedUppers(uppers: UpperClip[] | null | undefined): UpperClip[] {
  if (!uppers) return [];
  return [...uppers].sort((a, b) => a.start - b.start);
}

/** Timeline end of a piece: its start plus its output length. */
export function upperEnd(u: UpperClip): number {
  return u.start + upperLength(u.clip);
}

/** The largest end among the pieces, 0 when there are none. */
export function uppersEnd(uppers: UpperClip[] | null | undefined): number {
  if (!uppers || !uppers.length) return 0;
  return Math.max(...uppers.map(upperEnd));
}

/** The piece covering project time `t` (t >= start && t < upperEnd); when several overlap, the one with the latest start. */
export function upperPieceAt(uppers: UpperClip[] | null | undefined, t: number): UpperClip | null {
  if (!uppers) return null;
  let best: UpperClip | null = null;
  for (const u of uppers) {
    if (t >= u.start && t < upperEnd(u)) {
      if (!best || u.start > best.start) best = u;
    }
  }
  return best;
}

/**
 * Cuts the piece containing `t` into two at `t`. Returns null when no piece
 * contains t or when t is closer than `minPiece` seconds to that piece's start
 * or end. Otherwise a NEW array (sorted by start) where that piece is replaced
 * by two: the first keeps its clip id and gets outPoint = upperSourceTime(piece, t);
 * the second is a structuredClone of the piece's clip with a NEW id,
 * inPoint = upperSourceTime(piece, t) (the original outPoint stays), start: t,
 * and the same muted flag. Pure: the input is never mutated.
 */
export function splitUpperAt(uppers: UpperClip[], t: number, minPiece = 0.1): UpperClip[] | null {
  const piece = upperPieceAt(uppers, t);
  if (!piece) return null;
  const end = upperEnd(piece);
  if (t - piece.start < minPiece || end - t < minPiece) return null;
  const s = upperSourceTime(piece, t);
  const first: UpperClip = { ...piece, clip: { ...piece.clip, outPoint: s } };
  const second: UpperClip = {
    clip: { ...structuredClone(piece.clip), id: uid("clip"), inPoint: s },
    start: t,
    ...(piece.muted !== undefined ? { muted: piece.muted } : {}),
  };
  const rest = uppers.filter((u) => u !== piece);
  return [...rest, first, second].sort((a, b) => a.start - b.start);
}

/** Copy without the piece whose clip.id === id. */
export function removeUpperPiece(uppers: UpperClip[], id: string): UpperClip[] {
  return uppers.filter((u) => u.clip.id !== id);
}

/**
 * Adds a new upper piece for `clip` starting at `at` (negative counts as 0),
 * moving it to the next free space that is long enough when `at` is taken or
 * the space before the next piece is too short. Pieces never overlap.
 * If there is at least one existing piece and every existing piece is muted,
 * the new piece is muted too. Returns a new array sorted by start containing
 * the old pieces and the new one. The input array and its objects are not
 * changed.
 */
export function addUpperPiece(
  uppers: UpperClip[] | null | undefined,
  clip: Clip,
  at: number,
): { uppers: UpperClip[]; piece: UpperClip } {
  const sorted = sortedUppers(uppers);
  const length = upperLength(clip);
  const allMuted = sorted.length > 0 && sorted.every((u) => u.muted === true);
  const piece: UpperClip = {
    ...makeUpper(clip),
    start: 0,
    ...(allMuted ? { muted: true } : {}),
  };

  const candidates: number[] = [];
  candidates.push(Math.max(0, at));
  for (const u of sorted) {
    candidates.push(upperEnd(u));
  }
  candidates.sort((a, b) => a - b);

  let start = candidates[0];
  for (const c of candidates) {
    if (c < Math.max(0, at) - 1e-6) {
      continue;
    }
    const end = c + length;
    let fits = true;
    for (const u of sorted) {
      const uEnd = upperEnd(u);
      if (c < uEnd - 1e-6 && end > u.start + 1e-6) {
        fits = false;
        break;
      }
    }
    if (fits) {
      start = c;
      break;
    }
  }

  piece.start = start;
  const result = [...sorted, piece].sort((a, b) => a.start - b.start);
  return { uppers: result, piece };
}

/**
 * Clamp a wanted start for the piece with clip.id === id so it never overlaps
 * its neighbours and never starts before 0. If the piece is missing, returns
 * `wanted`. If there is no room in the allowed interval, returns the piece's
 * current start. Finally snaps to prevEnd or nextStart - length when within
 * `snap` seconds.
 */
export function clampUpperStart(uppers: UpperClip[], id: string, wanted: number, snap = 0.15): number {
  const piece = uppers.find((u) => u.clip.id === id);
  if (!piece) return wanted;
  const length = upperLength(piece.clip);
  const others = uppers.filter((u) => u !== piece);
  let prevEnd = 0;
  let nextStart = Infinity;
  for (const o of others) {
    if (o.start < piece.start) {
      const e = upperEnd(o);
      if (e > prevEnd) prevEnd = e;
    } else if (o.start >= piece.start) {
      if (o.start < nextStart) nextStart = o.start;
    }
  }
  const lo = Math.max(0, prevEnd);
  const hi = nextStart - length;
  let result: number;
  if (hi < lo) {
    result = piece.start;
  } else {
    result = Math.min(Math.max(wanted, lo), hi);
  }
  if (Math.abs(result - prevEnd) <= snap) {
    result = prevEnd;
  } else if (Number.isFinite(nextStart) && Math.abs(result + length - nextStart) <= snap) {
    result = nextStart - length;
  }
  return result;
}

/**
 * Returns a NEW array where the piece with clip.id === id has its start replaced
 * by clampUpperStart(uppers, id, start). The other pieces are the same objects.
 */
export function moveUpperPiece(uppers: UpperClip[], id: string, start: number): UpperClip[] {
  const clamped = clampUpperStart(uppers, id, start);
  return uppers.map((u) => (u.clip.id === id ? { ...u, start: clamped } : u));
}

/**
 * Returns a NEW array where the piece with clip.id === id has its start moved
 * back to the end of the piece immediately before it (closing the gap between
 * them). Returns null when the piece is missing, when there is no piece before
 * it, or when there is no gap to close (it already touches its predecessor).
 * Pure: the input is never mutated.
 */
export function closeGapBefore(uppers: UpperClip[], id: string): UpperClip[] | null {
  const piece = uppers.find((u) => u.clip.id === id);
  if (!piece) return null;
  let prevEnd = 0;
  let hasPrev = false;
  for (const o of uppers) {
    if (o === piece) continue;
    if (o.start < piece.start) {
      const e = upperEnd(o);
      if (e > prevEnd) prevEnd = e;
      hasPrev = true;
    }
  }
  if (!hasPrev) return null;
  if (piece.start <= prevEnd) return null;
  return uppers.map((u) => (u.clip.id === id ? { ...u, start: prevEnd } : u));
}

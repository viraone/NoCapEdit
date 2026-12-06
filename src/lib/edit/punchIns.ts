export interface Range {
  start: number;
  end: number;
}

export interface LaughLike {
  start: number;
  end: number;
  score: number;
}

export const PUNCH_LEAD = 2.0;
export const PUNCH_TAIL = 1.0;
export const PUNCH_MIN_START = 3.0;
export const PUNCH_END_MARGIN = 1.0;
export const PUNCH_MIN_LENGTH = 1.5;
export const PUNCH_MAX = 3;
export const PUNCH_SPACING = 6;
export const PUNCH_FACTOR = 1.3;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function planPunchIns(laughs: LaughLike[], duration: number): Range[] {
  const candidates: { start: number; end: number; score: number }[] = [];
  for (const laugh of laughs) {
    const start = Math.max(laugh.start - PUNCH_LEAD, PUNCH_MIN_START);
    const end = Math.min(laugh.start + PUNCH_TAIL, duration - PUNCH_END_MARGIN);
    if (end - start < PUNCH_MIN_LENGTH) continue;
    candidates.push({ start, end, score: laugh.score });
  }

  candidates.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.start - b.start));

  const accepted: Range[] = [];
  for (const c of candidates) {
    if (accepted.length >= PUNCH_MAX) break;
    const tooClose = accepted.some((a) => Math.abs(a.start - c.start) < PUNCH_SPACING);
    if (tooClose) continue;
    accepted.push({ start: round2(c.start), end: round2(c.end) });
  }

  accepted.sort((a, b) => a.start - b.start);
  return accepted;
}

export function tightZoom(
  baseZoom: number,
  source: { width: number; height: number },
  frame: { width: number; height: number },
): number | null {
  const wanted = baseZoom * PUNCH_FACTOR;
  const sharpCap = 2.5 / Math.max(frame.width / source.width, frame.height / source.height);
  const zoom = round2(Math.min(wanted, sharpCap, 4));
  if (zoom - baseZoom < 0.08) return null;
  return zoom;
}

export function splitForPunchIns<T extends { id: string; inPoint: number; outPoint: number; speed: number; zoom: number }>(
  clip: T,
  ranges: Range[],
  tight: number,
  makeId: () => string,
): T[] {
  if (ranges.length === 0) return [clip];

  const reelDuration = (clip.outPoint - clip.inPoint) / clip.speed;
  const clamped = ranges
    .map((r) => ({
      start: Math.max(0, Math.min(r.start, reelDuration)),
      end: Math.max(0, Math.min(r.end, reelDuration)),
    }))
    .filter((r) => r.end > r.start)
    .sort((a, b) => a.start - b.start);

  const toMedia = (t: number) => clip.inPoint + t * clip.speed;

  const pieces: T[] = [];
  let cursor = 0;
  for (const r of clamped) {
    if (r.start > cursor) {
      pieces.push({ ...clip, id: makeId(), inPoint: toMedia(cursor), outPoint: toMedia(r.start), zoom: clip.zoom });
    }
    pieces.push({ ...clip, id: makeId(), inPoint: toMedia(r.start), outPoint: toMedia(r.end), zoom: tight });
    cursor = r.end;
  }
  if (cursor < reelDuration) {
    pieces.push({ ...clip, id: makeId(), inPoint: toMedia(cursor), outPoint: toMedia(reelDuration), zoom: clip.zoom });
  }

  return pieces;
}

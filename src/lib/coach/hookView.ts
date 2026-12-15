export interface Piece {
  start: number;
  end: number;
  label?: string;
}

const MIN_PART = 0.05;

function isHook(label?: string): boolean {
  if (!label) return false;
  return label.trim().toLowerCase() === "hook";
}

/**
 * Index of the first piece (index >= 1 only) whose label is "Hook"
 * (compare trimmed, case-insensitive); -1 when none.
 */
export function hookIndex<T extends Piece>(pieces: T[]): number {
  for (let i = 1; i < pieces.length; i++) {
    if (isHook(pieces[i].label)) return i;
  }
  return -1;
}

/**
 * The indices in the order they play: when hookFirst and hookIndex(pieces) = h >= 1:
 * [h, ...every other index in ascending order]; otherwise [0, 1, ..., n-1].
 */
export function playOrder<T extends Piece>(pieces: T[], hookFirst: boolean): number[] {
  const n = pieces.length;
  if (!hookFirst) {
    return Array.from({ length: n }, (_, i) => i);
  }
  const h = hookIndex(pieces);
  if (h < 1) {
    return Array.from({ length: n }, (_, i) => i);
  }
  const order: number[] = [h];
  for (let i = 0; i < n; i++) {
    if (i !== h) order.push(i);
  }
  return order;
}

/**
 * The pieces as they will play, as COPIES ({ ...p }), for the story plan:
 * when hookFirst, in playOrder (hook first, labels unchanged);
 * when not hookFirst and a hook exists: time order, the Hook piece's label removed
 * (delete the property) and the first piece's label set to "Opening";
 * when no hook: copies in time order unchanged.
 */
export function viewPieces<T extends Piece>(pieces: T[], hookFirst: boolean): T[] {
  if (hookFirst) {
    const order = playOrder(pieces, true);
    return order.map(i => ({ ...pieces[i] }));
  }

  const h = hookIndex(pieces);
  const copies = pieces.map(p => ({ ...p }));
  if (h >= 1) {
    delete copies[h].label;
    copies[0].label = "Opening";
  }
  return copies;
}

/**
 * Returns `parts` with the hook's time range cut out, ascending, as new objects:
 * a part wholly inside [hook.start, hook.end] disappears; a part that overlaps keeps
 * only the pieces outside the hook (a part that contains the hook becomes up to two parts);
 * a leftover shorter than 0.05 s is dropped; parts that do not overlap are copied unchanged.
 *
 * splitHook([{start:25,end:35},{start:64,end:70},{start:91,end:95}], {start:64,end:70}) -> [{25,35},{91,95}]
 * splitHook([{start:64,end:75}], {start:64,end:70}) -> [{70,75}]
 * splitHook([{start:60,end:75}], {start:64,end:70}) -> [{60,64},{70,75}]
 */
export function splitHook(
  parts: { start: number; end: number }[],
  hook: { start: number; end: number }
): { start: number; end: number }[] {
  const result: { start: number; end: number }[] = [];
  for (const part of parts) {
    if (part.end <= hook.start || part.start >= hook.end) {
      result.push({ start: part.start, end: part.end });
      continue;
    }
    if (part.start >= hook.start && part.end <= hook.end) {
      continue;
    }
    if (part.start < hook.start && part.end > hook.end) {
      if (hook.start - part.start >= MIN_PART) {
        result.push({ start: part.start, end: hook.start });
      }
      if (part.end - hook.end >= MIN_PART) {
        result.push({ start: hook.end, end: part.end });
      }
      continue;
    }
    if (part.start < hook.start) {
      if (hook.start - part.start >= MIN_PART) {
        result.push({ start: part.start, end: hook.start });
      }
    } else {
      if (part.end - hook.end >= MIN_PART) {
        result.push({ start: hook.end, end: part.end });
      }
    }
  }
  return result;
}

/**
 * True when there are at least 2 clips and the first clip's inPoint is greater than
 * the inPoint of some later clip by more than 1 second (first.inPoint - later.inPoint > 1).
 * Otherwise false (also for an empty array, one clip, clips in time order, or clips that
 * are only out of order by 1 second or less).
 */
export function opensOnLaterFootage(clips: { inPoint: number }[]): boolean {
  if (clips.length < 2) return false;
  const first = clips[0].inPoint;
  for (let i = 1; i < clips.length; i++) {
    if (first - clips[i].inPoint > 1) return true;
  }
  return false;
}

import { openingId } from "@/lib/recap/hook";
import { defaultEdit, editPieces, type MomentEdit } from "@/lib/recap/momentEdits";
import type { Cue, Range } from "@/lib/recap/trailerRanges";

export function currentOrder(
  order: string[],
  laughs: { id: string; start: number; end: number }[],
  kept: string[],
  opensWith: string | null,
): string[] {
  const laughMap = new Map(laughs.map(l => [l.id, l]));
  const keptSet = new Set(kept);

  const qualifies = (id: string): boolean => {
    return keptSet.has(id) && laughMap.has(id);
  };

  const startOf = (id: string): number => {
    const laugh = laughMap.get(id);
    return laugh ? laugh.start : 0;
  };

  if (order.length === 0) {
    const first = openingId(laughs, kept, opensWith);
    const others = kept
      .filter(id => laughMap.has(id) && id !== first)
      .sort((a, b) => startOf(a) - startOf(b));

    if (first) {
      return [first, ...others];
    }
    return others;
  }

  const result: string[] = [];
  const seen = new Set<string>();

  for (const id of order) {
    if (qualifies(id) && !seen.has(id)) {
      result.push(id);
      seen.add(id);
    }
  }

  const remaining = kept
    .filter(id => qualifies(id) && !seen.has(id))
    .sort((a, b) => startOf(a) - startOf(b));

  return [...result, ...remaining];
}

export function moveId(ids: string[], id: string, delta: -1 | 1): string[] {
  const index = ids.indexOf(id);
  if (index === -1) {
    return [...ids];
  }

  const targetIndex = index + delta;
  if (targetIndex < 0 || targetIndex >= ids.length) {
    return [...ids];
  }

  const newIds = [...ids];
  newIds[index] = newIds[targetIndex];
  newIds[targetIndex] = id;
  return newIds;
}

export function orderedRanges(
  ids: string[],
  laughs: { id: string; start: number; end: number }[],
  edits: Record<string, MomentEdit>,
  cues: Cue[],
  duration: number,
): Range[] {
  const laughMap = new Map(laughs.map(l => [l.id, l]));
  const used: Range[] = [];
  const result: Range[] = [];

  for (const id of ids) {
    const laugh = laughMap.get(id);
    if (!laugh) continue;

    const edit = edits[id] ?? defaultEdit(laugh, cues, duration);
    const pieces = editPieces(edit);

    for (const piece of pieces) {
      let start = piece.start;
      let end = piece.end;
      let drop = false;

      for (const u of used) {
        if (start >= u.start && end <= u.end) {
          drop = true;
          break;
        }

        if (start >= u.start && start < u.end) {
          start = u.end;
        }

        if (end > u.start && end <= u.end) {
          end = u.start;
        }

        if (u.start > start && u.end < end) {
          // Used range lies inside the piece. Keep only the part before it.
          end = u.start;
        }
      }

      if (drop) continue;

      if (end - start >= 0.5) {
        result.push({ start, end });
        used.push({ start, end });
      }
    }
  }

  return result;
}

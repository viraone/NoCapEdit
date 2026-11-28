import { defaultEdit, editPieces, keptRanges, type MomentEdit } from "@/lib/recap/momentEdits";
import type { Cue, Range } from "@/lib/recap/trailerRanges";

export interface HookLaugh {
  id: string;
  start: number;
  end: number;
}

export const SHOT_CHOICES = [0, 1, 2, 3.5] as const;
export const DEFAULT_SHOT = 1;

export function openingId(
  laughs: HookLaugh[],
  kept: string[],
  chosen: string | null,
): string | null {
  if (chosen && kept.includes(chosen)) {
    return chosen;
  }
  for (const laugh of laughs) {
    if (kept.includes(laugh.id)) {
      return laugh.id;
    }
  }
  return null;
}

export function startOnWords(range: Range, cues: Cue[]): Range {
  const sortedCues = cues.slice().sort((a, b) => a.start - b.start);
  const cue = sortedCues.find(c => c.end > range.start + 0.05 && c.start < range.end);

  if (cue && cue.start > range.start + 0.1) {
    const newStart = cue.start - 0.1;
    if (range.end - newStart >= 1) {
      return { start: newStart, end: range.end };
    }
  }

  return { start: range.start, end: range.end };
}

export function trailerOrder(
  laughs: HookLaugh[],
  kept: string[],
  edits: Record<string, MomentEdit>,
  cues: Cue[],
  duration: number,
  chosen: string | null,
): Range[] {
  const keptLaughs = laughs.filter(l => kept.includes(l.id));
  const all = keptRanges(keptLaughs, edits, cues, duration);

  const first = openingId(laughs, kept, chosen);
  if (!first) return all;

  const firstLaugh = laughs.find(l => l.id === first);
  if (!firstLaugh) return all;

  const openingEdit = edits[first] ?? defaultEdit(firstLaugh, cues, duration);
  const openingPieces = editPieces(openingEdit);

  const front: Range[] = [];
  const rest: Range[] = [];

  for (const r of all) {
    const overlaps = openingPieces.some(p => r.start < p.end && p.start < r.end);
    if (overlaps) {
      front.push(r);
    } else {
      rest.push(r);
    }
  }

  if (!edits[first] && front.length > 0) {
    front[0] = startOnWords(front[0], cues);
  }

  return [...front, ...rest];
}

export function hookAsk(
  laughs: HookLaugh[],
  kept: string[],
  textFor: (laugh: HookLaugh) => string,
): { ids: string[]; moments: { text: string; seconds: number }[] } {
  const ids: string[] = [];
  const moments: { text: string; seconds: number }[] = [];

  for (const laugh of laughs) {
    if (!kept.includes(laugh.id)) continue;
    const text = textFor(laugh).trim();
    if (!text) continue;
    if (ids.length >= 12) break;

    ids.push(laugh.id);
    moments.push({
      text,
      seconds: Math.max(1, Math.round(laugh.end - laugh.start)),
    });
  }

  return { ids, moments };
}

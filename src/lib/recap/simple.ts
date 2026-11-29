import { defaultEdit, type MomentEdit } from "@/lib/recap/momentEdits";
import { fitMoments } from "@/lib/recap/polish";
import { activeCuts } from "@/lib/recap/setAside";
import type { Cue } from "@/lib/recap/trailerRanges";

export interface Laugh {
  id: string;
  start: number;
  end: number;
}

export function oneLengthEach(
  laughs: Laugh[],
  kept: string[],
  edits: Record<string, MomentEdit>,
  setAside: Record<string, string>,
  cues: Cue[],
  duration: number,
  length: number,
  extra: number,
  opensWith: string | null,
): Record<string, MomentEdit> {
  const cuts = activeCuts(edits, setAside);
  const keptSet = new Set(kept);
  const keptLaughs = laughs.filter((l) => keptSet.has(l.id));
  
  const result: Record<string, MomentEdit> = { ...edits };

  if (length > 0) {
    const fit = fitMoments(keptLaughs, cuts, cues, duration, length, extra, opensWith);
    for (const id of kept) {
      const laugh = laughs.find((l) => l.id === id);
      if (!laugh) continue;
      result[id] = fit.edits[id] ?? cuts[id] ?? defaultEdit(laugh, cues, duration);
    }
  } else {
    for (const id of kept) {
      const laugh = laughs.find((l) => l.id === id);
      if (!laugh) continue;
      result[id] = cuts[id] ?? defaultEdit(laugh, cues, duration);
    }
  }

  return result;
}

export function fitTo(
  laughs: Laugh[],
  kept: string[],
  cues: Cue[],
  duration: number,
  seconds: number,
  extra: number,
  opensWith: string | null,
): { edits: Record<string, MomentEdit>; tooMany: number } {
  const keptSet = new Set(kept);
  const keptLaughs = laughs.filter((l) => keptSet.has(l.id));
  
  const fit = fitMoments(keptLaughs, {}, cues, duration, seconds, extra, opensWith);
  
  const edits: Record<string, MomentEdit> = { ...fit.edits };
  
  const fitIds = new Set(fit.ids);
  
  for (const id of kept) {
    if (!fitIds.has(id)) {
      const laugh = laughs.find((l) => l.id === id);
      if (laugh) {
        const start = Math.max(0, laugh.start - 2);
        edits[id] = { pieces: [{ start, end: start + 3 }] };
      }
    }
  }
  
  return { edits, tooMany: fit.dropped };
}

export function totalSeconds(kept: string[], edits: Record<string, MomentEdit>): number {
  let sum = 0;
  for (const id of kept) {
    const edit = edits[id];
    if (edit) {
      for (const p of edit.pieces) {
        sum += p.end - p.start;
      }
    }
  }
  return sum;
}

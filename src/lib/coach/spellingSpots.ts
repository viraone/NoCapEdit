import { wrongSpellings } from "@/lib/coach/tiktokChecks";

export type Spot = { kind: "overlay" | "cue"; id: string; start: number; text: string };

export function findSpots(
  project: {
    overlays: { id: string; kind: string; text?: string; start: number; end: number }[];
    cues: { id?: string; start: number; end: number; text: string }[];
  },
  find: string[],
): Spot[] {
  if (find.length === 0) return [];

  const spots: Spot[] = [];

  for (const overlay of project.overlays) {
    if (overlay.kind !== "text") continue;
    const text = overlay.text;
    if (!text) continue;
    if (wrongSpellings([text], find).length > 0) {
      spots.push({ kind: "overlay", id: overlay.id, start: overlay.start, text });
    }
  }

  project.cues.forEach((cue, index) => {
    if (wrongSpellings([cue.text], find).length > 0) {
      spots.push({ kind: "cue", id: cue.id ?? String(index), start: cue.start, text: cue.text });
    }
  });

  return spots.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    if (a.kind === b.kind) return 0;
    return a.kind === "overlay" ? -1 : 1;
  });
}

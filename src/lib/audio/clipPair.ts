import type { Clip } from "@/lib/models/project";

/** Which clips a right-click on a clip's sound menu should work on: the clicked clip and its neighbour at the join. */
export function clipPair(
  clips: Clip[],
  clipId: string,
  nearStart: boolean,
): { ids: string[]; other: "next" | "previous" | null } {
  const idx = clips.findIndex((c) => c.id === clipId);
  if (idx === -1) return { ids: [], other: null };
  if (nearStart && idx > 0) return { ids: [clips[idx - 1].id, clipId], other: "previous" };
  if (idx < clips.length - 1) return { ids: [clipId, clips[idx + 1].id], other: "next" };
  if (idx > 0) return { ids: [clips[idx - 1].id, clipId], other: "previous" };
  return { ids: [clipId], other: null };
}

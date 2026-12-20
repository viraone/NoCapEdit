import type { VideoProject } from "@/lib/models/project";
import { type AreaResult } from "@/lib/chat/areas/shared";
import { planClips, applyClips, type ClipsChange } from "@/lib/chat/areas/clipsArea";

export type MoreChange = ClipsChange;

const CLIPS_TYPES: readonly string[] = [
  "join_fade",
  "split_piece",
  "speed",
  "duplicate_piece",
];

export function isMore(c: { type: string }): c is MoreChange {
  return CLIPS_TYPES.includes(c.type);
}

export function planMore(
  project: VideoProject,
  e: Record<string, unknown>
): AreaResult<MoreChange> {
  const clipsResult = planClips(project, e);
  if (clipsResult !== null) {
    return clipsResult;
  }
  return null;
}

export function applyMore(
  draft: VideoProject,
  changes: readonly { type: string }[]
): number {
  let count = 0;
  for (const change of changes) {
    if (isMore(change) && CLIPS_TYPES.includes(change.type)) {
      if (applyClips(draft, change)) {
        count++;
      }
    }
  }
  return count;
}

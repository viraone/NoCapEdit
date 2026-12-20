import type { VideoProject } from "@/lib/models/project";
import { type AreaResult } from "@/lib/chat/areas/shared";
import { planClips, applyClips, type ClipsChange } from "@/lib/chat/areas/clipsArea";
import { planSound, applySound, type SoundChange, SOUND_TYPES, SOUND_ACTIONS } from "@/lib/chat/areas/soundArea";

export type MoreChange = ClipsChange | SoundChange;

const CLIPS_TYPES: readonly string[] = [
  "join_fade",
  "split_piece",
  "speed",
  "duplicate_piece",
];

export function isMore(c: { type: string }): c is MoreChange {
  return CLIPS_TYPES.includes(c.type) || SOUND_TYPES.includes(c.type);
}

export function planMore(
  project: VideoProject,
  e: Record<string, unknown>
): AreaResult<MoreChange> {
  const clipsResult = planClips(project, e);
  if (clipsResult !== null) {
    return clipsResult;
  }
  const soundResult = planSound(project, e);
  if (soundResult !== null) {
    return soundResult;
  }
  return null;
}

export function applyMore(
  draft: VideoProject,
  changes: readonly { type: string }[]
): number {
  let count = 0;
  for (const change of changes) {
    if (isMore(change)) {
      if (CLIPS_TYPES.includes(change.type)) {
        if (applyClips(draft, change as ClipsChange)) {
          count++;
        }
      } else if (SOUND_TYPES.includes(change.type)) {
        if (applySound(draft, change as SoundChange)) {
          count++;
        }
      }
    }
  }
  return count;
}

export type ActionChange = Extract<MoreChange, { type: "clean_noise" | "original_sound" }>;

export function actionsOf(changes: readonly { type: string }[]): ActionChange[] {
  return changes.filter((c) => SOUND_ACTIONS.includes(c.type)) as ActionChange[];
}

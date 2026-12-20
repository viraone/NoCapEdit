import type { VideoProject } from "@/lib/models/project";
import { type AreaResult } from "@/lib/chat/areas/shared";
import { planClips, applyClips, type ClipsChange } from "@/lib/chat/areas/clipsArea";
import { planSound, applySound, type SoundChange, SOUND_TYPES, SOUND_ACTIONS } from "@/lib/chat/areas/soundArea";
import { planCaptions, applyCaptions, type CaptionsChange, CAPTION_TYPES, CAPTION_ACTIONS } from "@/lib/chat/areas/captionsArea";

export type MoreChange = ClipsChange | SoundChange | CaptionsChange;

const CLIPS_TYPES: readonly string[] = [
  "join_fade",
  "split_piece",
  "speed",
  "duplicate_piece",
];

type Area = {
  types: readonly string[];
  plan: (project: VideoProject, e: Record<string, unknown>) => AreaResult<MoreChange>;
  apply: (draft: VideoProject, change: MoreChange) => boolean;
};

const AREAS: Area[] = [
  { types: CLIPS_TYPES, plan: planClips, apply: (d, c) => applyClips(d, c as ClipsChange) },
  { types: SOUND_TYPES, plan: planSound, apply: (d, c) => applySound(d, c as SoundChange) },
  { types: CAPTION_TYPES, plan: planCaptions, apply: (d, c) => applyCaptions(d, c as CaptionsChange) },
];

const ACTION_TYPES: readonly string[] = [...SOUND_ACTIONS, ...CAPTION_ACTIONS];

export function isMore(c: { type: string }): c is MoreChange {
  return AREAS.some((area) => area.types.includes(c.type));
}

export function planMore(
  project: VideoProject,
  e: Record<string, unknown>
): AreaResult<MoreChange> {
  for (const area of AREAS) {
    const result = area.plan(project, e);
    if (result !== null) {
      return result;
    }
  }
  return null;
}

export function applyMore(
  draft: VideoProject,
  changes: readonly { type: string }[]
): number {
  let count = 0;
  for (const change of changes) {
    const area = AREAS.find((a) => a.types.includes(change.type));
    if (area) {
      if (area.apply(draft, change as MoreChange)) {
        count++;
      }
    }
  }
  return count;
}

export type ActionChange = Extract<MoreChange, { type: "clean_noise" | "original_sound" | "translate_captions" }>;

export function actionsOf(changes: readonly { type: string }[]): ActionChange[] {
  return changes.filter((c) => ACTION_TYPES.includes(c.type)) as ActionChange[];
}

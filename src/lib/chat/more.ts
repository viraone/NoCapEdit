import type { VideoProject } from "@/lib/models/project";
import { type AreaResult } from "@/lib/chat/areas/shared";
import { planClips, applyClips, type ClipsChange } from "@/lib/chat/areas/clipsArea";
import { planSound, applySound, type SoundChange, SOUND_TYPES, SOUND_ACTIONS } from "@/lib/chat/areas/soundArea";
import { planCaptions, applyCaptions, type CaptionsChange, CAPTION_TYPES, CAPTION_ACTIONS } from "@/lib/chat/areas/captionsArea";
import { planText, applyText, type TextChange, TEXT_TYPES } from "@/lib/chat/areas/textArea";
import { planPictures, applyPictures, type PicturesChange, PICTURE_TYPES, PICTURE_ACTIONS } from "@/lib/chat/areas/picturesArea";
import { planFrame, applyFrame, type FrameChange, FRAME_TYPES, FRAME_ACTIONS } from "@/lib/chat/areas/frameArea";
import { planFinish, applyFinish, type FinishChange, FINISH_TYPES, FINISH_ACTIONS } from "@/lib/chat/areas/finishArea";

export type MoreChange = ClipsChange | SoundChange | CaptionsChange | TextChange | PicturesChange | FrameChange | FinishChange;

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
  { types: TEXT_TYPES, plan: planText, apply: (d, c) => applyText(d, c as TextChange) },
  { types: PICTURE_TYPES, plan: planPictures, apply: (d, c) => applyPictures(d, c as PicturesChange) },
  { types: FRAME_TYPES, plan: planFrame, apply: (d, c) => applyFrame(d, c as FrameChange) },
  { types: FINISH_TYPES, plan: planFinish, apply: (d, c) => applyFinish(d, c as FinishChange) },
];

const ACTION_TYPES: readonly string[] = [...SOUND_ACTIONS, ...CAPTION_ACTIONS, ...PICTURE_ACTIONS, ...FRAME_ACTIONS, ...FINISH_ACTIONS];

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

export type ActionChange = Extract<MoreChange, { type: "clean_noise" | "original_sound" | "translate_captions" | "cut_out_picture" | "follow_person" | "save_version" | "export_video" | "open" }>;

export function actionsOf(changes: readonly { type: string }[]): ActionChange[] {
  return changes.filter((c) => ACTION_TYPES.includes(c.type)) as ActionChange[];
}

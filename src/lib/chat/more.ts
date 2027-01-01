import type { VideoProject } from "@/lib/models/project";
import { type AreaResult } from "@/lib/chat/areas/shared";
import { planClips, applyClips, type ClipsChange, CLIPS_ACTIONS } from "@/lib/chat/areas/clipsArea";
import { planSound, applySound, type SoundChange, SOUND_TYPES, SOUND_ACTIONS } from "@/lib/chat/areas/soundArea";
import { planCaptions, applyCaptions, type CaptionsChange, CAPTION_TYPES, CAPTION_ACTIONS } from "@/lib/chat/areas/captionsArea";
import { planText, applyText, type TextChange, TEXT_TYPES } from "@/lib/chat/areas/textArea";
import { planPictures, applyPictures, type PicturesChange, PICTURE_TYPES, PICTURE_ACTIONS } from "@/lib/chat/areas/picturesArea";
import { planFrame, applyFrame, type FrameChange, FRAME_TYPES, FRAME_ACTIONS } from "@/lib/chat/areas/frameArea";
import { planFinish, applyFinish, type FinishChange, FINISH_TYPES, FINISH_ACTIONS } from "@/lib/chat/areas/finishArea";
import { planFiles, applyFiles, type FilesChange, FILE_TYPES, FILE_ACTIONS } from "@/lib/chat/areas/filesArea";
import { planPost, applyPost, type PostChange, POST_TYPES, POST_ACTIONS } from "@/lib/chat/areas/postArea";
import { planRun, applyRun, type RunChange, RUN_TYPES, RUN_ACTIONS } from "@/lib/chat/areas/runArea";
import { planPick, applyPick, type PickChange, PICK_TYPES, PICK_ACTIONS } from "@/lib/chat/areas/pickArea";
import { planLook, applyLook, type LookChange, LOOK_TYPES } from "@/lib/chat/areas/lookArea";
import { planMark, applyMark, type MarkChange, MARK_TYPES, MARK_ACTIONS } from "@/lib/chat/areas/markArea";
import { planTiming, applyTiming, type TimingChange, TIMING_TYPES } from "@/lib/chat/areas/timingArea";

export type MoreChange = ClipsChange | SoundChange | CaptionsChange | TextChange | PicturesChange | FrameChange | FinishChange | FilesChange | RunChange | PostChange | PickChange | LookChange | MarkChange | TimingChange;

const CLIPS_TYPES: readonly string[] = [
  "join_fade",
  "split_piece",
  "speed",
  "duplicate_piece",
  "extend_piece",
  "finish_sentence",
  "keep_parts",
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
  { types: FILE_TYPES, plan: planFiles, apply: (d, c) => applyFiles(d, c as FilesChange) },
  { types: RUN_TYPES, plan: planRun, apply: (d, c) => applyRun(d, c as RunChange) },
  { types: PICK_TYPES, plan: planPick, apply: (d, c) => applyPick(d, c as PickChange) },
  { types: POST_TYPES, plan: planPost, apply: (d, c) => applyPost(d, c as PostChange) },
  { types: LOOK_TYPES, plan: planLook, apply: (d, c) => applyLook(d, c as LookChange) },
  { types: MARK_TYPES, plan: planMark, apply: () => applyMark() > 0 },
  { types: TIMING_TYPES, plan: planTiming, apply: (d, c) => applyTiming(d, c as TimingChange) },
];

const ACTION_TYPES: readonly string[] = [...CLIPS_ACTIONS, ...SOUND_ACTIONS, ...CAPTION_ACTIONS, ...PICTURE_ACTIONS, ...FRAME_ACTIONS, ...FINISH_ACTIONS, ...FILE_ACTIONS, ...RUN_ACTIONS, ...POST_ACTIONS, ...PICK_ACTIONS, ...MARK_ACTIONS];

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

export type ActionChange = Extract<MoreChange, { type: "clean_noise" | "original_sound" | "translate_captions" | "cut_out_picture" | "follow_person" | "save_version" | "export_video" | "open" | "add_picture" | "add_intro_picture" | "add_music" | "stick_to_video" | "run_tool" | "stop_jobs" | "post_story" | "post_reel" | "pick_opening" | "undo_last" | "remove_watermark" | "finish_sentence" | "keep_parts" }>;

export function actionsOf(changes: readonly { type: string }[]): ActionChange[] {
  return changes.filter((c) => ACTION_TYPES.includes(c.type)) as ActionChange[];
}

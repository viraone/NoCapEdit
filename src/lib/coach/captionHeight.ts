import type { VideoProject } from "@/lib/models/project";
import { isTikTok } from "@/lib/coach/audience";

const CAPTION_LIMIT = 0.78;
const CAPTION_SLACK = 0.03;
const RAISE_TARGET = 0.74;

export function captionsTooLow(project: VideoProject): boolean {
  if (isTikTok(project)) return false;
  if (!project.captions.visible) return false;
  if (project.cues.length === 0) return false;

  const limit = CAPTION_LIMIT - CAPTION_SLACK;

  if (project.subtitleStyle.y + CAPTION_SLACK > CAPTION_LIMIT) return true;

  for (const cue of project.cues) {
    if (cue.anchor && cue.anchor.y > limit) return true;
  }

  return false;
}

export function raiseCaptions(draft: VideoProject): void {
  if (draft.subtitleStyle.y > RAISE_TARGET) {
    draft.subtitleStyle.y = RAISE_TARGET;
  }

  for (const cue of draft.cues) {
    if (cue.anchor && cue.anchor.y > RAISE_TARGET) {
      cue.anchor.y = RAISE_TARGET;
    }
  }
}

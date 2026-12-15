import { BANNER_ID } from "@/lib/coach/banner";
import { layoutClips } from "@/lib/models/timeline";
import type { VideoProject, TextOverlay } from "@/lib/models/project";

/**
 * Finds the end time of the first sentence in the cues.
 * A sentence ends when the text ends with ., ! or ? (optionally followed by a quote or bracket).
 * Returns null if no such cue is found or the list is empty.
 */
export function firstSentenceEnd(cues: { start: number; end: number; text: string }[]): number | null {
  if (!cues || cues.length === 0) return null;

  const sorted = [...cues].sort((a, b) => a.start - b.start);
  const sentenceEndRegex = /[.!?]["')\]]?$/;

  for (const cue of sorted) {
    const trimmed = cue.text.trim();
    if (!trimmed) continue;
    if (sentenceEndRegex.test(trimmed)) {
      return cue.end;
    }
  }

  return null;
}

/**
 * Adjusts the banner overlay's start and end times based on the first sentence end,
 * clamped between 2 and 4 seconds, and limited by the total timeline duration.
 */
export function fitBanner(draft: VideoProject): void {
  const banner = draft.overlays.find(
    (o): o is TextOverlay => o.kind === "text" && o.id.startsWith(BANNER_ID)
  );

  if (!banner) return;

  // Calculate total timeline duration
  let total = banner.end;

  const clips = draft.clips;
  if (clips && clips.length > 0) {
    const layout = layoutClips(clips);
    if (layout.length > 0) {
      let maxEnd = 0;
      for (const item of layout) {
        // Spec: "each item has start and a clip with inPoint, outPoint, optional speed"
        // Spec: "length is (outPoint - inPoint) / (speed > 0 ? speed : 1)"
        // Spec: "total = the largest item start + length"
        const clip = item.clip;
        const speed = clip.speed && clip.speed > 0 ? clip.speed : 1;
        const length = (clip.outPoint - clip.inPoint) / speed;
        const end = item.start + length;
        if (end > maxEnd) {
          maxEnd = end;
        }
      }
      total = maxEnd;
    }
  } else {
    // Fallback to largest end among cues and banner itself if no clips
    let maxEnd = banner.end;
    if (draft.cues && Array.isArray(draft.cues)) {
      for (const cue of draft.cues) {
        if (cue.end > maxEnd) {
          maxEnd = cue.end;
        }
      }
    }
    total = maxEnd;
  }

  // Calculate sentence end
  let sentence: number | null = null;
  if (draft.cues && Array.isArray(draft.cues)) {
    sentence = firstSentenceEnd(draft.cues);
  }

  // Default to 3 seconds if no sentence end found
  const targetEnd = sentence ?? 3;

  // Clamp between 2 and 4
  let newEnd = Math.max(2, Math.min(4, targetEnd));

  // Limit by total timeline duration
  newEnd = Math.min(newEnd, total);

  banner.start = 0;
  banner.end = newEnd;
}

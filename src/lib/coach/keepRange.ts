import type { VideoProject } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";
import { cutRange } from "@/lib/coach/edits";

/**
 * Keeps only the part of the video between `from` and `to` (timeline seconds)
 * and drops the rest, on the draft in place.
 */
export function keepRange(draft: VideoProject, from: number, to: number): boolean {
  if (from < 0) return false;
  if (to <= from) return false;

  const layouts = layoutClips(draft.clips);
  if (!layouts.length) return false;
  const total = layouts[layouts.length - 1].end;

  const clampedTo = Math.min(to, total);
  if (clampedTo - from < 1) return false;

  // Remember text overlays whose start is under 1s
  const openingTitles = draft.overlays
    .filter(o => o.kind === "text" && o.start < 1)
    .map(o => ({ ...o }));

  // Collect ids of overlays completely outside the kept part, excluding opening titles
  const openingTitleIds = new Set(openingTitles.map(o => o.id));
  const idsToRemove = draft.overlays
    .filter(o => (o.end <= from || o.start >= clampedTo) && !openingTitleIds.has(o.id))
    .map(o => o.id);

  // Remove [to, total] first, then [0, from]
  let changed = false;

  if (total - clampedTo >= 0.05) {
    if (cutRange(draft, clampedTo, total)) {
      changed = true;
    }
  }

  if (from >= 0.05) {
    if (cutRange(draft, 0, from)) {
      changed = true;
    }
  }

  if (!changed) return false;

  // Filter out the collected ids from draft.overlays
  draft.overlays = draft.overlays.filter(o => !idsToRemove.includes(o.id));

  // Fix opening titles: they must be at 0s with their old length, clamped to new video length
  const newLayouts = layoutClips(draft.clips);
  const newTotal = newLayouts.length ? newLayouts[newLayouts.length - 1].end : 0;

  for (const saved of openingTitles) {
    const existing = draft.overlays.find(o => o.id === saved.id);
    const desiredEnd = Math.min(saved.end - saved.start, newTotal);
    const desiredStart = 0;
    const desiredEndClamped = Math.max(desiredStart, desiredEnd);

    if (existing) {
      existing.start = desiredStart;
      existing.end = desiredEndClamped;
    } else {
      // It was removed by the cut; add it back
      draft.overlays.push({
        ...saved,
        start: desiredStart,
        end: desiredEndClamped,
      });
    }
  }

  return true;
}

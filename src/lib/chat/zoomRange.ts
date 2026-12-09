import type { VideoProject } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";
import { splitClipAt } from "@/lib/models/clipOps";

export function zoomRange(draft: VideoProject, from: number, to: number, factor = 1.25): boolean {
  const layouts = layoutClips(draft.clips);
  if (!layouts.length) return false;
  
  const total = layouts[layouts.length - 1].end;
  const start = Math.max(0, Math.min(from, total));
  const end = Math.max(0, Math.min(to, total));
  
  if (end - start < 0.2) return false;

  const work = structuredClone(draft);
  
  const needsSplit = (time: number) => {
    const currentLayouts = layoutClips(work.clips);
    const loc = currentLayouts.find(l => time > l.start && time < l.end);
    if (!loc) return false;
    if (Math.abs(time - loc.start) < 0.2 || Math.abs(time - loc.end) < 0.2) return false;
    return true;
  };

  if (needsSplit(end)) {
    splitClipAt(work, end);
  }
  if (needsSplit(start)) {
    splitClipAt(work, start);
  }

  const finalLayouts = layoutClips(work.clips);
  let changed = false;
  
  for (const l of finalLayouts) {
    if (l.start >= start - 0.06 && l.end <= end + 0.06) {
      const clip = work.clips.find(c => c.id === l.clip.id);
      if (clip) {
        clip.zoom = Math.min(3, clip.zoom * factor);
        changed = true;
      }
    }
  }
  
  if (!changed) return false;
  
  draft.clips = work.clips;
  return true;
}

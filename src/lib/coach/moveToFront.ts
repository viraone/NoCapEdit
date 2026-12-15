import type { VideoProject } from "@/lib/models/project";
import { splitClipAt } from "@/lib/models/clipOps";
import { layoutClips } from "@/lib/models/timeline";

/** Moves the timeline range [a, b] to the front; everything before a follows it. */
export function moveRangeToFront(draft: VideoProject, a: number, b: number): boolean {
  // Step 1: range already at the front
  if (a < 0.05) return true;

  // Step 2: reject too-short range or range past the end
  const initialLayouts = layoutClips(draft.clips);
  const timelineEnd = initialLayouts.length ? initialLayouts[initialLayouts.length - 1].end : 0;
  if (b - a < 0.05 || b > timelineEnd + 0.05) return false;

  // Step 3: snapshot for rollback
  const snap = structuredClone(draft);

  // Step 4: split clips at b then a so block boundaries align with clip edges
  for (const t of [b, a]) {
    const layouts = layoutClips(draft.clips);
    const inside = layouts.find((l) => t > l.start + 0.02 && t < l.end - 0.02);
    if (inside) {
      if (splitClipAt(draft, t) === null) {
        Object.assign(draft, snap);
        return false;
      }
    }
  }

  // Step 5: classify clips into block, before, after
  const layouts = layoutClips(draft.clips);
  const block = layouts.filter((l) => l.start >= a - 0.02 && l.end <= b + 0.02);
  const before = layouts.filter((l) => l.end <= a + 0.02);
  const after = layouts.filter((l) => l.start >= b - 0.02);
  const blockDuration = block.reduce((sum, l) => sum + l.duration, 0);
  if (block.length === 0 || Math.abs(blockDuration - (b - a)) > 0.05) {
    Object.assign(draft, snap);
    return false;
  }

  // Step 6: reorder clips and disable transitions that would eat length
  draft.clips = [...block.map((l) => l.clip), ...before.map((l) => l.clip), ...after.map((l) => l.clip)];
  const lastBlock = block[block.length - 1];
  if (lastBlock.clip.transition) {
    lastBlock.clip.transition = { ...lastBlock.clip.transition, type: "none" };
  }
  if (before.length > 0) {
    const lastBefore = before[before.length - 1];
    if (lastBefore.clip.transition) {
      lastBefore.clip.transition = { ...lastBefore.clip.transition, type: "none" };
    }
  }

  // Step 7: remap caption, overlay and voiceover times
  const L = b - a;
  const move = (t: number): number => {
    if (t >= a - 0.001 && t < b - 0.001) return t - a;
    if (t < a - 0.001) return t + L;
    return t;
  };

  for (const cue of draft.cues) {
    const d = move(cue.start) - cue.start;
    cue.start += d;
    cue.end += d;
    if (cue.words) {
      for (const w of cue.words) {
        w.start += d;
        w.end += d;
      }
    }
  }

  for (const o of draft.overlays) {
    if (o.start < 0.05) continue;
    const d = move(o.start) - o.start;
    o.start += d;
    o.end += d;
  }

  for (const v of draft.voiceovers) {
    if (v.start < 0.05) continue;
    const d = move(v.start) - v.start;
    v.start += d;
  }

  draft.cues.sort((x, y) => x.start - y.start);

  // Step 8: success
  return true;
}

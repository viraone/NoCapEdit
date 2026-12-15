import type { VideoProject } from "@/lib/models/project";
import { keepPieces } from "@/lib/coach/keepPieces";
import { moveRangeToFront } from "@/lib/coach/moveToFront";
import { layoutClips } from "@/lib/models/timeline";
import { fitBanner } from "@/lib/coach/bannerFit";

export function keepHookFirst(
  draft: VideoProject,
  hook: { start: number; end: number },
  rest: { start: number; end: number }[],
  screenWords?: string
): boolean {
  // 1. Validation
  if (hook.end <= hook.start) return false;
  if (!Array.isArray(rest) || rest.length === 0) return false;

  for (let i = 0; i < rest.length; i++) {
    const r = rest[i];
    if (r.end <= r.start) return false;
    if (i > 0) {
      const prev = rest[i - 1];
      if (r.start < prev.end) return false;
    }
    // Check overlap with hook
    if (hook.start < r.end && hook.end > r.start) return false;
  }

  // 2. If hook is already earliest, just use keepPieces
  const isHookEarliest = rest.every((r) => r.start >= hook.start);
  if (isHookEarliest) {
    return keepPieces(draft, [hook, ...rest], screenWords);
  }

  // 3. Otherwise cut in time order first, then move the hook's block to the front.
  const snap = structuredClone(draft);
  const L = hook.end - hook.start;
  if (L < 0.5) return false;
  const all = [...rest, hook].sort((x, y) => x.start - y.start);
  if (!keepPieces(draft, all, screenWords)) { Object.assign(draft, snap); return false; }
  const lay = layoutClips(draft.clips);
  const speedOf = (c: { speed?: number }) => c.speed && c.speed > 0 ? c.speed : 1;
  const startItem = lay.find((l) => l.clip.inPoint - 0.06 <= hook.start && hook.start < l.clip.outPoint);
  const endItem = lay.find((l) => l.clip.inPoint < hook.end && hook.end <= l.clip.outPoint + 0.06);
  if (!startItem || !endItem) { Object.assign(draft, snap); return false; }
  const a = startItem.start + Math.max(0, hook.start - startItem.clip.inPoint) / speedOf(startItem.clip);
  const b = endItem.start + Math.min(endItem.clip.outPoint - endItem.clip.inPoint, hook.end - endItem.clip.inPoint) / speedOf(endItem.clip);
  if (b - a < 0.5 || !moveRangeToFront(draft, a, b)) { Object.assign(draft, snap); return false; }
  fitBanner(draft); // the move may have shifted the banner; put it back on the first frame
  return true;
}

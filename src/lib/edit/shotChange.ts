import { greyAtSource, JUMP_MIN, meanAbsDiff } from "@/lib/coach/pictureProbe";
import type { VideoProject } from "@/lib/models/project";

const STEP = 0.1;
const MOST = 50;

/** Does the source picture jump to another shot between these two times (the footage a longer edge brings in)? */
export async function hasShotChange(
  project: VideoProject,
  urls: Record<string, string>,
  clipId: string,
  from: number,
  to: number,
): Promise<boolean> {
  if (to - from < 0.02) return false;
  const steps = Math.min(MOST, Math.ceil((to - from) / STEP));
  const gap = (to - from) / steps;
  let prev: Uint8Array | null = null;
  for (let i = 0; i <= steps; i++) {
    const cur = await greyAtSource(project, urls, clipId, from + gap * i);
    // Two frames a tenth of a second apart this different are two shots, not movement.
    if (prev && cur && meanAbsDiff(prev, cur) >= JUMP_MIN) return true;
    prev = cur;
  }
  return false;
}

import { layoutClips } from "@/lib/models/timeline";
import type { VideoProject } from "@/lib/models/project";

export function nearLaugh(from: number, to: number, laughter: { start: number; end: number }[] | null | undefined): boolean {
  if (!laughter || laughter.length === 0) return false;
  for (const laugh of laughter) {
    if (from < laugh.end + 1.5 && to > laugh.start) {
      return true;
    }
  }
  return false;
}

export function laughterOnTimeline(
  project: VideoProject,
  laughter: { assetId: string; start: number; end: number }[] | null
): { start: number; end: number }[] | null {
  if (!laughter) return null;

  const layouts = layoutClips(project.clips);
  const result: { start: number; end: number }[] = [];

  for (const layout of layouts) {
    const clip = layout.clip;
    for (const laugh of laughter) {
      if (laugh.assetId !== clip.assetId) continue;

      const a = Math.max(laugh.start, clip.inPoint);
      const b = Math.min(laugh.end, clip.outPoint);

      if (b <= a) continue;

      const start = layout.start + (a - clip.inPoint) / clip.speed;
      const end = layout.start + (b - clip.inPoint) / clip.speed;

      result.push({ start, end });
    }
  }

  result.sort((x, y) => x.start - y.start);
  return result;
}

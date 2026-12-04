import type { VideoProject } from "@/lib/models/project";
import { clipPanAt } from "@/lib/models/project";
import { getFormat } from "@/lib/models/formats";

export interface PosterPlan {
  key: string;
  assetId: string;
  time: number;
  zoom: number;
  pan: { x: number; y: number };
  frame: { width: number; height: number };
}

export function posterPlan(p: VideoProject): PosterPlan | null {
  if (!p.clips || p.clips.length === 0) return null;
  const clip = p.clips[0];
  const time = clip.inPoint + Math.min(1, (clip.outPoint - clip.inPoint) / 2);
  const pan = clipPanAt(clip, time);
  const zoom = clip.zoom;
  const f = getFormat(p.formatId);
  const width = 540;
  const height = Math.round(540 * f.height / f.width);
  const key = `${p.id}:${p.updatedAt}`;
  return {
    key,
    assetId: clip.assetId,
    time,
    zoom,
    pan,
    frame: { width, height },
  };
}

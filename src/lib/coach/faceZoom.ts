import { zoomRange } from "@/lib/chat/zoomRange";
import type { VideoProject } from "@/lib/models/project";

export const OPENING_ZOOM_SECONDS = 3;
export const OPENING_ZOOM_FACTOR = 1.8;

export function zoomOpening(draft: VideoProject, seconds = OPENING_ZOOM_SECONDS, factor = OPENING_ZOOM_FACTOR): boolean {
  return zoomRange(draft, 0, seconds, factor);
}

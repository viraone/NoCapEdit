import type { VideoProject } from "@/lib/models/project";

/** "Would re-cutting this reel with Waist-up bring the face closer?" */
export function recutHelps(project: VideoProject): boolean {
  const framing = project.reel?.framing;
  if (framing === "waist") return false;
  if (framing === "full" || framing === "wide") return true;
  // No framing recorded (older reels, Waist-up was the default): false when any clip has a reframe whose zoom is greater than 1.05, otherwise true.
  const hasSignificantReframe = project.clips.some(
    (c) => c.reframe && c.reframe.zoom !== undefined && c.reframe.zoom > 1.05,
  );
  return !hasSignificantReframe;
}

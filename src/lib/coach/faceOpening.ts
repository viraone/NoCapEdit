import type { Clip, VideoProject } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";
import { splitClipAt } from "@/lib/models/clipOps";
import { autoReframeWaistUp, type WaistUpReframe } from "@/lib/tracking/autoReframe";
import type { Frame } from "@/lib/captions/renderer";

export const FACE_OPENING_SECONDS = 3;

/** The clip at timeline 0, as a clone trimmed to the opening `seconds`. */
export function openingClip(project: VideoProject, seconds: number): Clip | null {
  const layouts = layoutClips(project.clips);
  if (!layouts.length) return null;
  const first = layouts[0].clip;
  return { ...structuredClone(first), outPoint: Math.min(first.outPoint, first.inPoint + seconds * first.speed) };
}

/** Follows the face over the opening seconds, reusing the reel maker's tracker. */
export async function detectOpeningFace(o: {
  project: VideoProject;
  urls: Record<string, string>;
  frame: Frame;
  seconds?: number;
  signal?: AbortSignal;
  onProgress?: (message: string) => void;
}): Promise<WaistUpReframe> {
  const clip = openingClip(o.project, o.seconds ?? FACE_OPENING_SECONDS);
  if (!clip) throw new Error("Add a video first.");
  const videoUrl = o.urls[clip.assetId];
  if (!videoUrl) throw new Error("The video is not loaded yet.");
  return await autoReframeWaistUp({ videoUrl, clip, frame: o.frame, signal: o.signal, onProgress: (m) => o.onProgress?.(m) });
}

/** Zooms the first `seconds` of the timeline toward the face, splitting the first clip when it is longer. */
export function applyFaceOpening(draft: VideoProject, seconds: number, r: { zoom: number; keyframes: WaistUpReframe["keyframes"] }): boolean {
  if (!draft.clips.length) return false;
  const layouts = layoutClips(draft.clips);
  const first = layouts[0];
  if (first.end - first.start > seconds + 0.2) {
    if (splitClipAt(draft, seconds) === null) return false;
  }
  const piece = draft.clips.find((c) => c.id === first.clip.id);
  if (!piece) return false;
  piece.zoom = r.zoom;
  piece.reframe = { keyframes: r.keyframes, label: "Face tracking", zoom: r.zoom };
  return true;
}

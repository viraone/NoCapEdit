import type { VideoProject } from "@/lib/models/project";
import { captureFrames } from "@/lib/playback/compositor";

export const SAME_MAX = 0.1;
export const JUMP_MIN = 0.15;
export const JUMP_MAX = 0.26;
export const GAP_MIN = 2;
export const CROSSFADE = 0.2;

export function isJump(diff: number, sourceGap: number): boolean {
  return diff >= JUMP_MIN && diff <= JUMP_MAX && sourceGap >= GAP_MIN;
}

export function meanAbsDiff(a: Uint8Array, b: Uint8Array): number {
  if (a.length !== b.length) return 1;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += Math.abs(b[i] - a[i]);
  }
  return sum / a.length / 255;
}

export function sourceProbe(project: VideoProject, clipId: string, sourceTime: number): VideoProject | null {
  const clip = project.clips.find((c) => c.id === clipId);
  if (!clip) return null;

  const clonedClip = structuredClone(clip);
  
  let inPoint = 0;
  if (clonedClip.duration > 0.5) {
    inPoint = Math.max(0, Math.min(sourceTime, clonedClip.duration - 0.5));
  }
  
  const outPoint = Math.min(clonedClip.duration, inPoint + 0.5);
  
  clonedClip.inPoint = inPoint;
  clonedClip.outPoint = outPoint;
  clonedClip.speed = 1;
  clonedClip.transition = { type: "none", duration: clip.transition.duration };

  const probe: VideoProject = {
    ...structuredClone(project),
    clips: [clonedClip],
    cues: [],
    overlays: [],
    voiceovers: [],
    music: null,
  };

  return probe;
}

export async function capLead(
  early: number,
  similar: (d: number) => Promise<boolean>,
  step = 0.02,
): Promise<number> {
  const maxK = Math.round(early / step);
  for (let k = maxK; k >= 1; k--) {
    const d = Math.round(k * step * 100) / 100;
    if (d > early) continue;
    if (await similar(d)) {
      return d;
    }
  }
  return 0;
}

export async function greyAt(
  project: VideoProject,
  urls: Record<string, string>,
  time: number,
  signal?: AbortSignal,
): Promise<Uint8Array | null> {
  const w = 36;
  const h = 64;
  const greys: Uint8Array[] = [];
  
  try {
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no ctx");
    
    await captureFrames({
      project,
      urls,
      frame: { width: w, height: h },
      fps: 30,
      from: time,
      to: time + 1 / 30,
      images: () => undefined,
      includeCaptions: false,
      includeOverlays: false,
      format: "image/jpeg",
      quality: 0.7,
      signal,
      onFrame: async (d) => {
        const ab = new ArrayBuffer(d.length);
        new Uint8Array(ab).set(d);
        const blob = new Blob([ab], { type: "image/jpeg" });
        const bitmap = await createImageBitmap(blob);
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(bitmap, 0, 0, w, h);
        bitmap.close();
        const imageData = ctx.getImageData(0, 0, w, h);
        const data = imageData.data;
        const grey = new Uint8Array(w * h);
        for (let i = 0, j = 0; i < data.length; i += 4, j++) {
          grey[j] = (data[i] + data[i + 1] + data[i + 2]) / 3;
        }
        greys.push(grey);
      },
    });
  } catch {
    // capture failed
  }
  
  return greys[0] ?? null;
}

export async function greyAtSource(
  project: VideoProject,
  urls: Record<string, string>,
  clipId: string,
  sourceTime: number,
  signal?: AbortSignal,
): Promise<Uint8Array | null> {
  const probe = sourceProbe(project, clipId, sourceTime);
  if (!probe) return null;
  return greyAt(probe, urls, 0.03, signal);
}

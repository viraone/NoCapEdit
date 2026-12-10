import type { VideoProject } from "@/lib/models/project";
import { getFormat } from "@/lib/models/formats";
import { captureFrames } from "@/lib/playback/compositor";
import { layoutClips } from "@/lib/models/timeline";

export type Still = { time: number; jpeg: string };

function toDataUrl(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return "data:image/jpeg;base64," + btoa(binary);
}

function projectDuration(project: VideoProject): number {
  const layouts = layoutClips(project.clips);
  return layouts.reduce((max, l) => Math.max(max, l.end), 0);
}

export async function grabFrames(
  project: VideoProject,
  urls: Record<string, string>,
  times: number[],
  signal?: AbortSignal,
  longSide: number = 640,
  bare?: boolean,
): Promise<Still[]> {
  const format = getFormat(project.formatId);
  const fw = format.width;
  const fh = format.height;
  const scale = longSide / Math.max(fw, fh);
  let w = Math.round(fw * scale);
  let h = Math.round(fh * scale);
  if (w % 2 !== 0) w -= 1;
  if (h % 2 !== 0) h -= 1;
  if (w < 2) w = 2;
  if (h < 2) h = 2;

  const duration = projectDuration(project);
  const maxTime = Math.max(0, duration - 0.1);
  const clamped = times.map((t) => Math.min(Math.max(0, t), maxTime));
  const seen = new Set<number>();
  const uniqueTimes: number[] = [];
  for (const t of clamped) {
    const r = Math.round(t * 100) / 100;
    if (!seen.has(r)) {
      seen.add(r);
      uniqueTimes.push(t);
    }
  }

  const images = new Map<string, HTMLImageElement>();
  const imageAssetIds = new Set<string>();
  for (const ov of project.overlays) {
    if (ov.kind === "image") imageAssetIds.add(ov.assetId);
  }
  // Still pieces are also drawn as overlays or handled by the compositor's image getter if they are image assets.
  // The spec says "still pieces and image overlays". In this codebase, still pieces are often just clips with image assets or overlays.
  // VideoCanvas loads images for overlays with kind === "image".
  // We assume "still pieces" refers to any asset used as an image source in the project that the compositor needs via the images getter.
  // The compositor's images getter is used for overlays. Clips are videos.
  // If a clip is an image, it's usually handled differently or converted. 
  // Sticking to overlays with kind === "image" as per VideoCanvas.tsx pattern.
  
  await Promise.all(
    Array.from(imageAssetIds).map(async (id) => {
      const url = urls[id];
      if (!url) return;
      try {
        const img = new Image();
        img.src = url;
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Image load failed"));
        });
        images.set(id, img);
      } catch {
        // skip failed images
      }
    }),
  );

  const imagesGetter = (assetId: string) => images.get(assetId);

  const stills: Still[] = [];
  let lastError: unknown = null;

  for (const time of uniqueTimes) {
    if (signal?.aborted) throw new DOMException("Capture cancelled", "AbortError");
    try {
      let data: Uint8Array | null = null;
      await captureFrames({
        project,
        urls,
        frame: { width: w, height: h },
        fps: 1,
        from: time,
        to: time + 1, // captureFrames iterates i < total, so to-from=1 means 1 frame at time
        images: imagesGetter,
        includeCaptions: !bare,
        includeOverlays: !bare,
        format: "image/jpeg",
        quality: 0.7,
        signal,
        onFrame: (d) => {
          data = d;
          return Promise.resolve();
        },
      });
      if (data) {
        stills.push({ time, jpeg: toDataUrl(data) });
      }
    } catch (e) {
      if (signal?.aborted) throw e;
      lastError = e;
    }
  }

  if (stills.length === 0 && lastError) {
    throw lastError;
  }

  return stills;
}

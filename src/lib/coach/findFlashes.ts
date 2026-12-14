import type { VideoProject } from "@/lib/models/project";
import { getFormat } from "@/lib/models/formats";
import { captureFrames } from "@/lib/playback/compositor";
import { edgeWindows, changesIn, trimParts, RATE, type Part } from "@/lib/coach/flashTrim";

export async function findFlashes(
  project: VideoProject,
  urls: Record<string, string>,
  parts: Part[],
  signal?: AbortSignal,
): Promise<{ parts: Part[]; count: number }> {
  try {
    if (signal?.aborted) return { parts, count: 0 };

    const format = getFormat(project.formatId);
    const fw = format.width;
    const fh = format.height;
    const scale = 96 / Math.max(fw, fh);
    let w = Math.round(fw * scale);
    let h = Math.round(fh * scale);
    if (w % 2 !== 0) w -= 1;
    if (h % 2 !== 0) h -= 1;
    if (w < 2) w = 2;
    if (h < 2) h = 2;

    const images = new Map<string, HTMLImageElement>();
    const imageAssetIds = new Set<string>();
    for (const ov of project.overlays) {
      if (ov.kind === "image") imageAssetIds.add(ov.assetId);
    }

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

    const windows = edgeWindows(parts);
    const found: { index: number; side: "head" | "tail"; times: number[]; changes: number[] }[] = [];

    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d");
    if (!ctx) return { parts, count: 0 };

    for (const win of windows) {
      if (signal?.aborted) return { parts, count: 0 };

      const greys: Uint8Array[] = [];
      try {
        await captureFrames({
          project,
          urls,
          frame: { width: w, height: h },
          fps: RATE,
          from: win.from,
          to: win.to,
          images: imagesGetter,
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
        return { parts, count: 0 };
      }

      if (greys.length < 2) continue;

      const diffs: number[] = [];
      for (let i = 0; i < greys.length - 1; i++) {
        const g1 = greys[i];
        const g2 = greys[i + 1];
        let sum = 0;
        for (let j = 0; j < g1.length; j++) {
          sum += Math.abs(g2[j] - g1[j]);
        }
        diffs.push(sum / g1.length / 255);
      }

      const changes = changesIn(diffs);
      if (changes.length > 0) {
        found.push({
          index: win.index,
          side: win.side,
          times: win.times,
          changes,
        });
      }
    }

    return trimParts(parts, found);
  } catch {
    return { parts, count: 0 };
  }
}

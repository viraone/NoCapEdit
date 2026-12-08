import type { Still } from "@/lib/coach/grabFrames";

export function isBlackPixels(rgba: Uint8ClampedArray | number[]): boolean {
  if (rgba.length === 0) return false;
  const pixelCount = rgba.length / 4;
  let brightCount = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
    if (luminance > 32) {
      brightCount++;
    }
  }
  const brightRatio = brightCount / pixelCount;
  return brightRatio < 0.02;
}

export function snapToStills(times: number[], stillTimes: number[]): number[] {
  const result = new Set<number>();
  for (const t of times) {
    let nearest: number | null = null;
    let minDiff = Infinity;
    for (const st of stillTimes) {
      const diff = Math.abs(t - st);
      if (diff < minDiff) {
        minDiff = diff;
        nearest = st;
      }
    }
    if (nearest !== null && minDiff <= 0.3) {
      result.add(nearest);
    }
  }
  return Array.from(result).sort((a, b) => a - b);
}

export async function blackStillTimes(stills: Still[]): Promise<number[]> {
  if (typeof document === "undefined" || typeof Image === "undefined") {
    return [];
  }

  const results: number[] = [];
  const width = 64;
  const height = 114;

  for (const still of stills) {
    try {
      const img = new Image();
      let src = still.jpeg;
      if (!src.startsWith("data:image/jpeg;base64,")) {
        src = "data:image/jpeg;base64," + src;
      }
      img.src = src;

      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Image load failed"));
      });

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;

      ctx.drawImage(img, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const pixels = imageData.data;

      if (isBlackPixels(pixels)) {
        results.push(still.time);
      }
    } catch {
      // Treat undecodable stills as not black
    }
  }

  return results;
}

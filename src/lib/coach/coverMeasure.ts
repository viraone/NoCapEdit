import type { Rect } from "@/lib/coach/coverChecks";
import type { CoverSpot, CoverStyle, CoverFont, CoverPos } from "@/lib/coach/coverArt";
import { drawCover } from "@/lib/coach/coverArt";
import { changedBounds, changedContrast } from "@/lib/coach/coverPixels";
import { loadFaceBoxFinder, type FaceBoxFinder } from "@/lib/tracking/autoReframe";

export type CoverMeasure = {
  rect: Rect | null;
  contrast: number | null;
  face: Rect | null | undefined;
};

let finderPromise: Promise<FaceBoxFinder> | null = null;
let cachedJpeg: string | null = null;
let cachedFace: Rect | null | undefined = undefined;

function getFinder(): Promise<FaceBoxFinder> {
  if (!finderPromise) {
    finderPromise = loadFaceBoxFinder();
  }
  return finderPromise;
}

async function findFace(jpeg: string): Promise<Rect | null | undefined> {
  if (cachedJpeg === jpeg) return cachedFace;

  let result: Rect | null | undefined;
  try {
    const finder = await getFinder();
    const img = new Image();
    img.src = jpeg;
    await img.decode();
    const box = finder.find(img, true);
    if (box === null) {
      result = null;
    } else {
      const x0 = Math.max(0, Math.min(1, box.x));
      const y0 = Math.max(0, Math.min(1, box.y));
      const x1 = Math.max(0, Math.min(1, box.x + box.w));
      const y1 = Math.max(0, Math.min(1, box.y + box.h));
      result = { x0, y0, x1, y1 };
    }
  } catch {
    result = undefined;
  }

  cachedJpeg = jpeg;
  cachedFace = result;
  return result;
}

async function blobToPixels(blob: Blob): Promise<{ data: Uint8ClampedArray; width: number; height: number }> {
  const bitmap = await createImageBitmap(blob);
  const w = bitmap.width;
  const h = bitmap.height;

  let canvas: OffscreenCanvas | HTMLCanvasElement;
  let ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;

  if (typeof OffscreenCanvas !== "undefined") {
    canvas = new OffscreenCanvas(w, h);
    ctx = canvas.getContext("2d");
  } else {
    canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    ctx = canvas.getContext("2d");
  }

  if (!ctx) {
    bitmap.close();
    throw new Error("Could not get canvas context");
  }

  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();

  const imageData = ctx.getImageData(0, 0, w, h);
  return { data: imageData.data, width: w, height: h };
}

export async function measureCover(
  jpeg: string,
  title: string,
  spot: CoverSpot,
  style: CoverStyle,
  font: CoverFont,
  pos: CoverPos | null,
  size: number,
): Promise<CoverMeasure> {
  const face = await findFace(jpeg);

  if (!title.trim()) {
    return { rect: null, contrast: null, face };
  }

  try {
    const withWordsBlob = await drawCover(jpeg, title, spot, style, font, pos, size);
    const withoutBlob = await drawCover(jpeg, "", spot, style, font, pos, size);

    const withWords = await blobToPixels(withWordsBlob);
    const without = await blobToPixels(withoutBlob);

    if (withWords.width !== without.width || withWords.height !== without.height) {
      return { rect: null, contrast: null, face };
    }

    const w = withWords.width;
    const h = withWords.height;

    const found = changedBounds(without.data, withWords.data, w, h);
    const rect = found ? found.rect : null;
    const contrast = changedContrast(without.data, withWords.data, w, h);

    return { rect, contrast, face };
  } catch {
    return { rect: null, contrast: null, face };
  }
}

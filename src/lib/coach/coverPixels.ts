import type { Rect } from "@/lib/coach/coverChecks";

export const CHANGE_THRESHOLD = 24;
export const MIN_CHANGED_PIXELS = 30;

function isChanged(
  without: ArrayLike<number>,
  withTitle: ArrayLike<number>,
  index: number,
  threshold: number
): boolean {
  const dR = Math.abs(withTitle[index] - without[index]);
  const dG = Math.abs(withTitle[index + 1] - without[index + 1]);
  const dB = Math.abs(withTitle[index + 2] - without[index + 2]);
  return Math.max(dR, dG, dB) > threshold;
}

function channelLinear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance(r: number, g: number, b: number): number {
  return 0.2126 * channelLinear(r) + 0.7152 * channelLinear(g) + 0.0722 * channelLinear(b);
}

function contrastRatio(l1: number, l2: number): number {
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function changedBounds(
  without: ArrayLike<number>,
  withTitle: ArrayLike<number>,
  width: number,
  height: number,
  threshold = CHANGE_THRESHOLD,
  minCount = MIN_CHANGED_PIXELS
): { rect: Rect; count: number } | null {
  let count = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4;
      if (isChanged(without, withTitle, index, threshold)) {
        count++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (count < minCount) return null;

  const rect: Rect = {
    x0: minX / width,
    y0: minY / height,
    x1: (maxX + 1) / width,
    y1: (maxY + 1) / height,
  };

  return { rect, count };
}

export function changedContrast(
  without: ArrayLike<number>,
  withTitle: ArrayLike<number>,
  width: number,
  height: number,
  threshold = CHANGE_THRESHOLD,
  minCount = MIN_CHANGED_PIXELS
): number | null {
  const ratios: number[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4;
      if (isChanged(without, withTitle, index, threshold)) {
        const l1 = luminance(withTitle[index], withTitle[index + 1], withTitle[index + 2]);
        const l2 = luminance(without[index], without[index + 1], without[index + 2]);
        ratios.push(contrastRatio(l1, l2));
      }
    }
  }

  if (ratios.length < minCount) return null;

  ratios.sort((a, b) => a - b);
  const index = Math.floor(0.75 * (ratios.length - 1));
  return ratios[index];
}

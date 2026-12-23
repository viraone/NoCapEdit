import type { FracBox } from "@/lib/watermark/applyMark";

export interface Point {
  x: number;
  y: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(Math.max(n, min), max);
}

/** The box between two pointer positions, as fractions of a picture shown width x height pixels. Null when it is smaller than 8 x 8 shown pixels, or the picture has no size. */
export function boxFromDrag(
  a: Point,
  b: Point,
  width: number,
  height: number
): FracBox | null {
  if (width <= 0 || height <= 0) {
    return null;
  }

  const ax = clamp(a.x, 0, width);
  const ay = clamp(a.y, 0, height);
  const bx = clamp(b.x, 0, width);
  const by = clamp(b.y, 0, height);

  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);

  if (dx < 8 || dy < 8) {
    return null;
  }

  return {
    x: Math.min(ax, bx) / width,
    y: Math.min(ay, by) / height,
    w: dx / width,
    h: dy / height,
  };
}

/** CSS background values that zoom into the box (with some room around it), for a div of aspect ratio `aspect`. */
export function zoomView(
  box: FracBox,
  frameAspect: number
): { backgroundSize: string; backgroundPosition: string; aspect: number } {
  const vw = Math.min(1, box.w * 1.3);
  const vh = Math.min(1, box.h * 2.5);

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;

  const vx = clamp(cx - vw / 2, 0, 1 - vw);
  const vy = clamp(cy - vh / 2, 0, 1 - vh);

  const backgroundSize = `${round2(100 / vw)}% ${round2(100 / vh)}%`;

  const px = vw >= 1 ? 0 : (vx / (1 - vw)) * 100;
  const py = vh >= 1 ? 0 : (vy / (1 - vh)) * 100;
  const backgroundPosition = `${round2(px)}% ${round2(py)}%`;

  const aspect = (vw * frameAspect) / vh;

  return { backgroundSize, backgroundPosition, aspect };
}

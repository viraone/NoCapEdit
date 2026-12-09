import type { Crop, Shot } from "./shotRules";

export interface Placement {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

export function placeShot(
  srcW: number,
  srcH: number,
  crop: Crop | null,
  outW: number,
  outH: number
): Placement {
  let sx: number;
  let sy: number;
  let sw: number;
  let sh: number;
  if (crop) {
    sx = crop.x * srcW;
    sy = crop.y * srcH;
    sw = crop.w * srcW;
    sh = crop.h * srcH;
  } else {
    sx = 0;
    sy = 0;
    sw = srcW;
    sh = srcH;
  }

  const scale = Math.min(outW / sw, outH / sh);
  const dw = Math.round(sw * scale);
  const dh = Math.round(sh * scale);
  const dx = Math.round((outW - dw) / 2);
  const dy = Math.round((outH - dh) / 2);

  return { sx, sy, sw, sh, dx, dy, dw, dh };
}

export function pickFps(fps: number): 24 | 25 | 30 {
  if (fps >= 27.5) return 30;
  if (fps >= 24.5) return 25;
  return 24;
}

export function totalFrames(start: number, end: number, fps: number): number {
  return Math.max(0, Math.ceil((end - start) * fps - 1e-9));
}

export function framesForShot(
  shot: Shot,
  start: number,
  fps: number,
  offset: number,
  maxSource?: number
): { first: number; count: number; sourceTimes: number[] } {
  const first = Math.max(0, Math.ceil((shot.start - start) * fps - 1e-9));
  const last = Math.ceil((shot.end - start) * fps - 1e-9);
  const count = Math.max(0, last - first);

  const sourceTimes: number[] = [];
  for (let i = 0; i < count; i++) {
    let t = start + (first + i) / fps - offset;
    if (t < 0) t = 0;
    if (maxSource !== undefined && t > maxSource) t = maxSource;
    sourceTimes.push(t);
  }

  return { first, count, sourceTimes };
}

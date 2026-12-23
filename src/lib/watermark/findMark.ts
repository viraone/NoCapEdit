/** A box in the source video's pixels (whole numbers). */
export interface MarkBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The part of the frame that is read: the box plus a margin. `inner` is the box inside it (x1 and y1 are one past the last pixel). */
export interface MarkRegion {
  x: number;
  y: number;
  w: number;
  h: number;
  inner: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  };
}

export const MARK_MARGIN = 8;

export function regionFor(box: MarkBox, frameW: number, frameH: number): MarkRegion | null {
  let x = Math.round(box.x);
  let y = Math.round(box.y);
  let w = Math.round(box.w);
  let h = Math.round(box.h);

  if (x < 0) {
    w += x;
    x = 0;
  }
  if (y < 0) {
    h += y;
    y = 0;
  }
  if (x + w > frameW) {
    w = frameW - x;
  }
  if (y + h > frameH) {
    h = frameH - y;
  }

  if (w < 8 || h < 8) {
    return null;
  }

  const rx = Math.max(0, x - MARK_MARGIN);
  const ry = Math.max(0, y - MARK_MARGIN);
  const rw = Math.min(frameW, x + w + MARK_MARGIN) - rx;
  const rh = Math.min(frameH, y + h + MARK_MARGIN) - ry;

  return {
    x: rx,
    y: ry,
    w: rw,
    h: rh,
    inner: {
      x0: x - rx,
      y0: y - ry,
      x1: x - rx + w,
      y1: y - ry + h,
    },
  };
}

export function sampleFps(duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) {
    return 8;
  }
  let fps = 240 / duration;
  if (fps < 0.5) {
    fps = 0.5;
  }
  if (fps > 8) {
    fps = 8;
  }
  return Math.round(fps * 100) / 100;
}

export function findMark(
  gray: Uint8Array,
  w: number,
  h: number,
  inner: MarkRegion["inner"]
): { mask: Uint8Array; found: boolean; pixels: number } {
  const n = Math.floor(gray.length / (w * h));
  const mask = new Uint8Array(w * h);
  const boxW = inner.x1 - inner.x0;
  const boxH = inner.y1 - inner.y0;

  if (n < 1 || boxW <= 0 || boxH <= 0) {
    return { mask, found: false, pixels: 0 };
  }

  const sums = new Float64Array(w * h);
  const sqSums = new Float64Array(w * h);

  for (let f = 0; f < n; f++) {
    const offset = f * w * h;
    for (let i = 0; i < w * h; i++) {
      const v = gray[offset + i];
      sums[i] += v;
      sqSums[i] += v * v;
    }
  }

  const spread = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const mean = sums[i] / n;
    const varVal = sqSums[i] / n - mean * mean;
    spread[i] = Math.sqrt(Math.max(0, varVal));
  }

  const top = new Float64Array(w);
  const bottom = new Float64Array(w);
  let topCount = 0;
  let bottomCount = 0;

  for (let x = 0; x < w; x++) {
    let sum = 0;
    let count = 0;
    for (let y = inner.y0 - 6; y <= inner.y0 - 2; y++) {
      if (y >= 0) {
        sum += spread[y * w + x];
        count++;
      }
    }
    if (count > 0) {
      top[x] = sum / count;
      topCount++;
    }

    sum = 0;
    count = 0;
    for (let y = inner.y1 + 1; y <= inner.y1 + 5; y++) {
      if (y < h) {
        sum += spread[y * w + x];
        count++;
      }
    }
    if (count > 0) {
      bottom[x] = sum / count;
      bottomCount++;
    }
  }

  const hasTop = topCount > 0;
  const hasBottom = bottomCount > 0;

  if (!hasTop && hasBottom) {
    top.set(bottom);
  } else if (hasTop && !hasBottom) {
    bottom.set(top);
  }

  const marked = new Uint8Array(w * h);
  let markedCount = 0;

  for (let y = inner.y0; y < inner.y1; y++) {
    const k = (y - inner.y0 + 0.5) / (inner.y1 - inner.y0);
    for (let x = inner.x0; x < inner.x1; x++) {
      const idx = y * w + x;
      const ref = top[x] * (1 - k) + bottom[x] * k;
      const a = 1 - spread[idx] / Math.max(ref, 0.001);
      if (a > 0.08) {
        marked[idx] = 1;
        markedCount++;
      }
    }
  }

  const share = markedCount / (boxW * boxH);
  const found = n >= 24 && (hasTop || hasBottom) && share >= 0.004 && share <= 0.6;

  let pixels = 0;

  if (found) {
    let current = new Uint8Array(w * h);
    current.set(marked);
    let currentPixels = markedCount;

    for (let iter = 0; iter < 2; iter++) {
      const next = new Uint8Array(w * h);
      next.set(current);
      let nextPixels = currentPixels;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          if (current[idx]) {
            if (y > 0 && !current[idx - w]) {
              next[idx - w] = 1;
              nextPixels++;
            }
            if (y < h - 1 && !current[idx + w]) {
              next[idx + w] = 1;
              nextPixels++;
            }
            if (x > 0 && !current[idx - 1]) {
              next[idx - 1] = 1;
              nextPixels++;
            }
            if (x < w - 1 && !current[idx + 1]) {
              next[idx + 1] = 1;
              nextPixels++;
            }
          }
        }
      }
      current = next;
      currentPixels = nextPixels;
    }

    for (let i = 0; i < w * h; i++) {
      if (current[i]) {
        mask[i] = 255;
        pixels++;
      }
    }
  } else {
    for (let y = inner.y0; y < inner.y1; y++) {
      for (let x = inner.x0; x < inner.x1; x++) {
        const idx = y * w + x;
        mask[idx] = 255;
        pixels++;
      }
    }
  }

  return { mask, found, pixels };
}

export function fullMask(
  mask: Uint8Array,
  region: MarkRegion,
  frameW: number,
  frameH: number
): Uint8Array {
  const full = new Uint8Array(frameW * frameH);
  for (let y = 0; y < region.h; y++) {
    for (let x = 0; x < region.w; x++) {
      const srcIdx = y * region.w + x;
      const dstIdx = (region.y + y) * frameW + (region.x + x);
      full[dstIdx] = mask[srcIdx];
    }
  }
  return full;
}

import type { FracBox } from "@/lib/watermark/applyMark";

/** A sample of a banner frame. */
export interface BannerFrameSample {
  boxColor: string | null;
  textColor: string;
  coverColor: string;
  bgSpread: number;
  isNoisyBg: boolean;
  hasBox: boolean;
  innerBox: FracBox;
  avgRgb: [number, number, number];
}

/** Clamp a fractional box into a pixel rect with minimum 2x2. */
function clampRect(
  box: FracBox,
  width: number,
  height: number
): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Math.round(box.x * width);
  let y0 = Math.round(box.y * height);
  let x1 = Math.round((box.x + box.w) * width);
  let y1 = Math.round((box.y + box.h) * height);
  x0 = Math.max(0, Math.min(width - 1, x0));
  y0 = Math.max(0, Math.min(height - 1, y0));
  x1 = Math.max(0, Math.min(width, x1));
  y1 = Math.max(0, Math.min(height, y1));
  if (x1 - x0 < 2) {
    x1 = Math.min(width, x0 + 2);
    x0 = Math.max(0, x1 - 2);
  }
  if (y1 - y0 < 2) {
    y1 = Math.min(height, y0 + 2);
    y0 = Math.max(0, y1 - 2);
  }
  return { x0, y0, x1, y1 };
}

/** Luma of an RGB triple. */
function luma(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Convert RGB to lowercase #rrggbb. */
function toHex(r: number, g: number, b: number): string {
  const h = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

/** Median of each channel; fallback [0,0,0]. */
function medianRgb(pixels: [number, number, number][]): [number, number, number] {
  if (pixels.length === 0) {
    return [0, 0, 0];
  }
  const mid = (vals: number[]) => {
    const s = [...vals].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };
  return [
    mid(pixels.map((p) => p[0])),
    mid(pixels.map((p) => p[1])),
    mid(pixels.map((p) => p[2])),
  ];
}

/** Population std dev of luma. */
function lumStd(pixels: [number, number, number][]): number {
  if (pixels.length === 0) {
    return 0;
  }
  const lumas = pixels.map((p) => luma(p[0], p[1], p[2]));
  const mean = lumas.reduce((a, b) => a + b, 0) / lumas.length;
  const varSum = lumas.reduce((a, b) => a + (b - mean) * (b - mean), 0);
  return Math.sqrt(varSum / lumas.length);
}

/** Analyze a banner frame region. */
export function analyzeBannerFrame(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  box: FracBox
): BannerFrameSample {
  const { x0, y0, x1, y1 } = clampRect(box, width, height);
  const rectW = x1 - x0;
  const rectH = y1 - y0;

  const m = Math.max(4, Math.min(12, Math.round(Math.min(rectW, rectH) * 0.12)));
  const rx0 = Math.max(0, x0 - m);
  const ry0 = Math.max(0, y0 - m);
  const rx1 = Math.min(width, x1 + m);
  const ry1 = Math.min(height, y1 + m);

  const topRing: [number, number, number][] = [];
  const bottomRing: [number, number, number][] = [];
  const leftRing: [number, number, number][] = [];
  const rightRing: [number, number, number][] = [];

  for (let py = ry0; py < ry1; py++) {
    for (let px = rx0; px < rx1; px++) {
      if (px >= x0 && px < x1 && py >= y0 && py < y1) {
        continue;
      }
      const i = (py * width + px) * 4;
      const pixel: [number, number, number] = [rgba[i], rgba[i + 1], rgba[i + 2]];
      if (py < y0) {
        topRing.push(pixel);
      } else if (py >= y1) {
        bottomRing.push(pixel);
      } else if (px < x0) {
        leftRing.push(pixel);
      } else if (px >= x1) {
        rightRing.push(pixel);
      }
    }
  }

  const strips = [topRing, bottomRing, leftRing, rightRing].filter((s) => s.length > 0);
  let coverRgb: [number, number, number];
  let bgSpread: number;

  if (strips.length > 0) {
    const stripStats = strips.map((s) => ({
      pixels: s,
      spread: lumStd(s),
      median: medianRgb(s),
    }));
    stripStats.sort((a, b) => a.spread - b.spread);

    const cleanStrips = stripStats.filter((s) => s.spread <= 18);
    if (cleanStrips.length >= Math.min(stripStats.length, Math.max(2, Math.ceil(stripStats.length / 2)))) {
      const cleanRingPixels: [number, number, number][] = [];
      for (const s of cleanStrips) {
        cleanRingPixels.push(...s.pixels);
      }
      coverRgb = medianRgb(cleanRingPixels);
      bgSpread = cleanStrips[0].spread;
    } else {
      const idx = stripStats.length > 1 ? 1 : 0;
      coverRgb = stripStats[idx].median;
      bgSpread = stripStats[idx].spread;
    }
  } else {
    const ring: [number, number, number][] = [];
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        if (px === x0 || px === x1 - 1 || py === y0 || py === y1 - 1) {
          const i = (py * width + px) * 4;
          ring.push([rgba[i], rgba[i + 1], rgba[i + 2]]);
        }
      }
    }
    coverRgb = medianRgb(ring);
    bgSpread = ring.length > 1 ? lumStd(ring) : 0;
  }

  const coverColor = toHex(coverRgb[0], coverRgb[1], coverRgb[2]);
  const isNoisyBg = bgSpread > 18;

  const inside: [number, number, number, number, number][] = [];
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      const i = (py * width + px) * 4;
      const r = rgba[i];
      const g = rgba[i + 1];
      const b = rgba[i + 2];
      inside.push([r, g, b, px, py]);
      sumR += r;
      sumG += g;
      sumB += b;
    }
  }
  const total = inside.length;
  const avgRgb: [number, number, number] =
    total > 0 ? [sumR / total, sumG / total, sumB / total] : [0, 0, 0];

  // 1. Quantize pixels differing from coverRgb by Manhattan distance > 45
  const bucketCounts = new Map<string, number>();
  const bucketPixels = new Map<string, [number, number, number][]>();
  for (const p of inside) {
    const d =
      Math.abs(p[0] - coverRgb[0]) +
      Math.abs(p[1] - coverRgb[1]) +
      Math.abs(p[2] - coverRgb[2]);
    if (d > 45) {
      const key = `${Math.floor(p[0] / 16)},${Math.floor(p[1] / 16)},${Math.floor(p[2] / 16)}`;
      bucketCounts.set(key, (bucketCounts.get(key) || 0) + 1);
      if (!bucketPixels.has(key)) {
        bucketPixels.set(key, []);
      }
      bucketPixels.get(key)!.push([p[0], p[1], p[2]]);
    }
  }

  let dominantKey = "";
  let maxCount = 0;
  for (const [key, count] of bucketCounts) {
    if (count > maxCount) {
      maxCount = count;
      dominantKey = key;
    }
  }

  const boxSeeds = dominantKey ? (bucketPixels.get(dominantKey) || []) : [];

  // 2. Compute fillRgb candidate and fillPixels
  let fillRgb: [number, number, number] = coverRgb;
  const fillPixels: [number, number, number][] = [];
  if (boxSeeds.length >= 8) {
    fillRgb = medianRgb(boxSeeds);
    for (const p of inside) {
      const d =
        Math.abs(p[0] - fillRgb[0]) +
        Math.abs(p[1] - fillRgb[1]) +
        Math.abs(p[2] - fillRgb[2]);
      if (d <= 65) {
        fillPixels.push([p[0], p[1], p[2]]);
      }
    }
  }

  // 3. Check hasBox conditions
  const fillSpread = lumStd(fillPixels);
  const diff =
    Math.abs(fillRgb[0] - coverRgb[0]) +
    Math.abs(fillRgb[1] - coverRgb[1]) +
    Math.abs(fillRgb[2] - coverRgb[2]);
  const boxPixelsCoverPct = fillPixels.length / Math.max(1, total);

  let fx0 = x1;
  let fy0 = y1;
  let fx1 = x0;
  let fy1 = y0;
  for (const p of inside) {
    const d =
      Math.abs(p[0] - fillRgb[0]) +
      Math.abs(p[1] - fillRgb[1]) +
      Math.abs(p[2] - fillRgb[2]);
    if (d <= 65) {
      const [, , , px, py] = p;
      fx0 = Math.min(fx0, px);
      fy0 = Math.min(fy0, py);
      fx1 = Math.max(fx1, px + 1);
      fy1 = Math.max(fy1, py + 1);
    }
  }
  const innerW = Math.max(1, fx1 - fx0);
  const innerH = Math.max(1, fy1 - fy0);
  const innerFillRatio = fillPixels.length / (innerW * innerH);

  const hasBox = boxPixelsCoverPct >= 0.12 && innerFillRatio >= 0.52 && diff > 45 && fillSpread <= 28;
  const boxColor = hasBox ? toHex(fillRgb[0], fillRgb[1], fillRgb[2]) : null;

  let innerBox: FracBox;
  const textPixels: [number, number, number][] = [];
  let fillBaseRgb: [number, number, number];

  if (hasBox) {
    // 4. If hasBox
    fillBaseRgb = fillRgb;
    
    // innerBox: tight bounding box of fillPixels
    let mx0 = x1;
    let my0 = y1;
    let mx1 = x0;
    let my1 = y0;
    let count = 0;
    for (const p of inside) {
      const d =
        Math.abs(p[0] - fillRgb[0]) +
        Math.abs(p[1] - fillRgb[1]) +
        Math.abs(p[2] - fillRgb[2]);
      if (d <= 65) {
        const [, , , px, py] = p;
        mx0 = Math.min(mx0, px);
        my0 = Math.min(my0, py);
        mx1 = Math.max(mx1, px + 1);
        my1 = Math.max(my1, py + 1);
        count++;
      }
    }
    
    if (count >= 8) {
      const pad = 2;
      mx0 = Math.max(x0, mx0 - pad);
      my0 = Math.max(y0, my0 - pad);
      mx1 = Math.min(x1, mx1 + pad);
      my1 = Math.min(y1, my1 + pad);
      innerBox = {
        x: mx0 / width,
        y: my0 / height,
        w: (mx1 - mx0) / width,
        h: (my1 - my0) / height,
      };
    } else {
      innerBox = { x: x0 / width, y: y0 / height, w: rectW / width, h: rectH / height };
    }

    // Convert innerBox back to pixel bounds
    const { x0: ix0, y0: iy0, x1: ix1, y1: iy1 } = clampRect(innerBox, width, height);

    // textPixels: inside pixels inside [ix0..ix1, iy0..iy1] with dist > 65 from fillRgb
    for (const p of inside) {
      const [, , , px, py] = p;
      if (px >= ix0 && px < ix1 && py >= iy0 && py < iy1) {
        const d =
          Math.abs(p[0] - fillRgb[0]) +
          Math.abs(p[1] - fillRgb[1]) +
          Math.abs(p[2] - fillRgb[2]);
        if (d > 65) {
          textPixels.push([p[0], p[1], p[2]]);
        }
      }
    }
  } else {
    // 5. Else (!hasBox)
    fillBaseRgb = coverRgb;
    
    // textPixels: inside pixels with dist > 65 from coverRgb
    for (const p of inside) {
      const d =
        Math.abs(p[0] - coverRgb[0]) +
        Math.abs(p[1] - coverRgb[1]) +
        Math.abs(p[2] - coverRgb[2]);
      if (d > 65) {
        textPixels.push([p[0], p[1], p[2]]);
      }
    }

    // innerBox: tight bounding box of textPixels
    let mx0 = x1;
    let my0 = y1;
    let mx1 = x0;
    let my1 = y0;
    let count = 0;
    for (const p of inside) {
      const d =
        Math.abs(p[0] - coverRgb[0]) +
        Math.abs(p[1] - coverRgb[1]) +
        Math.abs(p[2] - coverRgb[2]);
      if (d > 65) {
        const [, , , px, py] = p;
        mx0 = Math.min(mx0, px);
        my0 = Math.min(my0, py);
        mx1 = Math.max(mx1, px + 1);
        my1 = Math.max(my1, py + 1);
        count++;
      }
    }

    if (count >= 8) {
      const pad = 2;
      mx0 = Math.max(x0, mx0 - pad);
      my0 = Math.max(y0, my0 - pad);
      mx1 = Math.min(x1, mx1 + pad);
      my1 = Math.min(y1, my1 + pad);
      innerBox = {
        x: mx0 / width,
        y: my0 / height,
        w: (mx1 - mx0) / width,
        h: (my1 - my0) / height,
      };
    } else {
      innerBox = { x: x0 / width, y: y0 / height, w: rectW / width, h: rectH / height };
    }
  }

  // 6. Compute textColor
  let textColor: string;
  if (textPixels.length >= 4) {
    const [tr, tg, tb] = medianRgb(textPixels);
    const l = luma(tr, tg, tb);
    const spread = Math.max(tr, tg, tb) - Math.min(tr, tg, tb);
    if (l < 60 && spread < 25) {
      textColor = "#000000";
    } else if (l > 215 && spread < 25) {
      textColor = "#ffffff";
    } else {
      textColor = toHex(tr, tg, tb);
    }
  } else {
    textColor = luma(fillBaseRgb[0], fillBaseRgb[1], fillBaseRgb[2]) < 128 ? "#ffffff" : "#000000";
  }

  return {
    boxColor,
    textColor,
    coverColor,
    bgSpread,
    isNoisyBg,
    hasBox,
    innerBox,
    avgRgb,
  };
}

/** Check whether a frame matches a reference banner sample. */
export function frameMatchesBanner(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  box: FracBox,
  ref: Pick<BannerFrameSample, "hasBox" | "boxColor" | "coverColor" | "avgRgb">
): boolean {
  const { x0, y0, x1, y1 } = clampRect(box, width, height);
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;
  let matchCount = 0;
  let diffCount = 0;
  const refBox = ref.boxColor
    ? [
        parseInt(ref.boxColor.slice(1, 3), 16),
        parseInt(ref.boxColor.slice(3, 5), 16),
        parseInt(ref.boxColor.slice(5, 7), 16),
      ]
    : null;
  const refCover = [
    parseInt(ref.coverColor.slice(1, 3), 16),
    parseInt(ref.coverColor.slice(3, 5), 16),
    parseInt(ref.coverColor.slice(5, 7), 16),
  ];
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      const i = (py * width + px) * 4;
      const r = rgba[i];
      const g = rgba[i + 1];
      const b = rgba[i + 2];
      sumR += r;
      sumG += g;
      sumB += b;
      count++;
      if (ref.hasBox && refBox) {
        const d = Math.abs(r - refBox[0]) + Math.abs(g - refBox[1]) + Math.abs(b - refBox[2]);
        if (d <= 70) {
          matchCount++;
        }
      } else {
        const d = Math.abs(r - refCover[0]) + Math.abs(g - refCover[1]) + Math.abs(b - refCover[2]);
        if (d >= 60) {
          diffCount++;
        }
      }
    }
  }
  if (count === 0) {
    return false;
  }
  const meanR = sumR / count;
  const meanG = sumG / count;
  const meanB = sumB / count;
  const meanDiff =
    Math.abs(meanR - ref.avgRgb[0]) +
    Math.abs(meanG - ref.avgRgb[1]) +
    Math.abs(meanB - ref.avgRgb[2]);
  const matchFrac = matchCount / count;
  const diffFrac = diffCount / count;
  const fracOk = ref.hasBox ? matchFrac >= 0.25 : diffFrac >= 0.03;
  return meanDiff <= 55 && fracOk;
}

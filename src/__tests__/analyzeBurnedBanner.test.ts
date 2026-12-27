import { describe, expect, it } from "vitest";
import { analyzeBannerFrame, frameMatchesBanner } from "@/lib/banners/bannerPixels";
import { findVisibleSpan } from "@/lib/banners/bannerSpan";
import type { FracBox } from "@/lib/watermark/applyMark";

function makeFrame(
  width: number,
  height: number,
  painter: (x: number, y: number) => [number, number, number]
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = painter(x, y);
      const i = (y * width + x) * 4;
      rgba[i] = r;
      rgba[i + 1] = g;
      rgba[i + 2] = b;
      rgba[i + 3] = 255;
    }
  }
  return rgba;
}

describe("findVisibleSpan", () => {
  it("returns the contiguous span containing the anchor", () => {
    const samples = [
      { time: 0, present: true },
      { time: 1, present: true },
      { time: 2, present: true },
      { time: 3, present: true },
      { time: 4, present: true },
      { time: 5, present: false },
      { time: 39.5, present: true },
      { time: 40, present: true },
      { time: 41, present: true },
      { time: 42, present: true },
    ];
    expect(findVisibleSpan(samples, 1.5)).toEqual({ start: 0, end: 4 });
    expect(findVisibleSpan(samples, 40.5)).toEqual({ start: 39.5, end: 42 });
  });

  it("does not bridge across present: false", () => {
    const samples = [
      { time: 0, present: true },
      { time: 1, present: true },
      { time: 2, present: false },
      { time: 3, present: true },
      { time: 4, present: true },
    ];
    expect(findVisibleSpan(samples, 1)).toEqual({ start: 0, end: 1 });
    expect(findVisibleSpan(samples, 3)).toEqual({ start: 3, end: 4 });
  });

  it("returns null when empty", () => {
    expect(findVisibleSpan([], 1)).toBeNull();
  });

  it("returns null when anchorTime is outside all true spans", () => {
    const samples = [
      { time: 0, present: true },
      { time: 1, present: true },
      { time: 2, present: false },
      { time: 3, present: true },
    ];
    expect(findVisibleSpan(samples, 2)).toBeNull();
    expect(findVisibleSpan(samples, 10)).toBeNull();
  });
});

describe("analyzeBannerFrame & frameMatchesBanner", () => {
  const width = 100;
  const height = 100;

  it("detects a solid green pill with black strokes (tight drag)", () => {
    const painter = (x: number, y: number): [number, number, number] => {
      if (x >= 20 && x < 80 && y >= 20 && y < 80) {
        if (x >= 30 && x < 70 && y >= 35 && y < 65) {
          if ((x + y) % 7 === 0) {
            return [0, 0, 0];
          }
        }
        return [76, 219, 131];
      }
      return [0, 0, 0];
    };
    const rgba = makeFrame(width, height, painter);
    const box: FracBox = { x: 0.2, y: 0.2, w: 0.6, h: 0.6 };
    const sample = analyzeBannerFrame(rgba, width, height, box);
    expect(sample.hasBox).toBe(true);
    expect(sample.isNoisyBg).toBe(false);
    expect(sample.coverColor).toBe("#000000");
    expect(sample.boxColor).toBe("#4cdb83");
    expect(sample.textColor).toBe("#000000");
  });

  it("detects a solid green pill with black strokes (loose drag)", () => {
    const painter = (x: number, y: number): [number, number, number] => {
      if (x >= 20 && x < 80 && y >= 20 && y < 80) {
        if (x >= 30 && x < 70 && y >= 35 && y < 65) {
          if ((x + y) % 7 === 0) {
            return [0, 0, 0];
          }
        }
        return [76, 219, 131];
      }
      return [0, 0, 0];
    };
    const rgba = makeFrame(width, height, painter);
    const box: FracBox = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
    const sample = analyzeBannerFrame(rgba, width, height, box);
    expect(sample.hasBox).toBe(true);
    expect(sample.isNoisyBg).toBe(false);
    expect(sample.coverColor).toBe("#000000");
    expect(sample.boxColor).toBe("#4cdb83");
    expect(sample.textColor).toBe("#000000");
  });

  it("detects white strokes on black bar without a box", () => {
    const painter = (x: number, y: number): [number, number, number] => {
      if (x >= 25 && x < 75 && y >= 35 && y < 65) {
        if ((x + y) % 3 === 0) {
          return [255, 255, 255];
        }
      }
      return [0, 0, 0];
    };
    const rgba = makeFrame(width, height, painter);
    const box: FracBox = { x: 0.15, y: 0.2, w: 0.7, h: 0.6 };
    const sample = analyzeBannerFrame(rgba, width, height, box);
    expect(sample.hasBox).toBe(false);
    expect(sample.boxColor).toBeNull();
    expect(sample.textColor).toBe("#ffffff");
    expect(sample.coverColor).toBe("#000000");
    expect(sample.isNoisyBg).toBe(false);
  });

  it("detects noisy background from striped outer ring", () => {
    const painter = (x: number, y: number): [number, number, number] => {
      if (x >= 20 && x < 80 && y >= 20 && y < 80) {
        return [76, 219, 131];
      }
      if ((x + y) % 2 === 0) {
        return [240, 240, 240];
      }
      return [10, 10, 10];
    };
    const rgba = makeFrame(width, height, painter);
    const box: FracBox = { x: 0.2, y: 0.2, w: 0.6, h: 0.6 };
    const sample = analyzeBannerFrame(rgba, width, height, box);
    expect(sample.isNoisyBg).toBe(true);
    expect(sample.bgSpread).toBeGreaterThan(18);
  });

  it("frameMatchesBanner returns true on same banner frame", () => {
    const painter = (x: number, y: number): [number, number, number] => {
      if (x >= 20 && x < 80 && y >= 20 && y < 80) {
        if (x >= 30 && x < 70 && y >= 35 && y < 65) {
          if ((x + y) % 7 === 0) {
            return [0, 0, 0];
          }
        }
        return [76, 219, 131];
      }
      return [0, 0, 0];
    };
    const rgba = makeFrame(width, height, painter);
    const box: FracBox = { x: 0.2, y: 0.2, w: 0.6, h: 0.6 };
    const sample = analyzeBannerFrame(rgba, width, height, box);
    const ref = {
      hasBox: sample.hasBox,
      boxColor: sample.boxColor,
      coverColor: sample.coverColor,
      avgRgb: sample.avgRgb,
    };
    expect(frameMatchesBanner(rgba, width, height, box, ref)).toBe(true);
  });

  it("frameMatchesBanner returns false on plain black frame", () => {
    const painter = (): [number, number, number] => [0, 0, 0];
    const rgba = makeFrame(width, height, painter);
    const box: FracBox = { x: 0.2, y: 0.2, w: 0.6, h: 0.6 };
    const ref = {
      hasBox: true,
      boxColor: "#4cdb83",
      coverColor: "#000000",
      avgRgb: [76, 219, 131] as [number, number, number],
    };
    expect(frameMatchesBanner(rgba, width, height, box, ref)).toBe(false);
  });
});

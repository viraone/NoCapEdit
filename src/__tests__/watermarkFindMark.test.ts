import { describe, expect, it } from "vitest";
import { findMark, fullMask, regionFor, sampleFps } from "@/lib/watermark/findMark";

function mulberry32(a: number) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const W = 60;
const H = 40;
const INNER = { x0: 8, y0: 8, x1: 52, y1: 32 };

function buildFrames(n: number, withBar: boolean, seed: number, identical = false) {
  const rand = mulberry32(seed);
  const gray = new Uint8Array(n * W * H);
  let b = Math.floor(rand() * 256);

  for (let f = 0; f < n; f++) {
    if (!identical) {
      b = Math.floor(rand() * 256);
    }
    const offset = f * W * H;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = offset + y * W + x;
        const isBar = withBar && x >= 20 && x <= 39 && y >= 18 && y <= 21;
        if (isBar) {
          gray[idx] = Math.round(0.3 * b + 0.7 * 90);
        } else {
          const noise = identical ? 0 : Math.round(rand() * 4 - 2);
          gray[idx] = Math.max(0, Math.min(255, b + noise));
        }
      }
    }
  }
  return gray;
}

describe("findMark", () => {
  it("finds a bar with 40 frames", () => {
    const gray = buildFrames(40, true, 123);
    const { mask, found, pixels } = findMark(gray, W, H, INNER);
    expect(found).toBe(true);
    expect(pixels).toBeGreaterThan(0);

    // Bar pixels are 255
    for (let y = 18; y <= 21; y++) {
      for (let x = 20; x <= 39; x++) {
        expect(mask[y * W + x]).toBe(255);
      }
    }

    // Specific checks
    expect(mask[10 * W + 10]).toBe(0);
    expect(mask[29 * W + 45]).toBe(0);
    expect(mask[16 * W + 20]).toBe(255);
    expect(mask[13 * W + 20]).toBe(0);
  });

  it("returns false with 10 frames", () => {
    const gray = buildFrames(10, true, 123);
    const { mask, found, pixels } = findMark(gray, W, H, INNER);
    expect(found).toBe(false);
    expect(pixels).toBe(44 * 24);

    for (let y = INNER.y0; y < INNER.y1; y++) {
      for (let x = INNER.x0; x < INNER.x1; x++) {
        expect(mask[y * W + x]).toBe(255);
      }
    }
    expect(mask[0]).toBe(0);
  });

  it("returns false without bar", () => {
    const gray = buildFrames(40, false, 123);
    const { found } = findMark(gray, W, H, INNER);
    expect(found).toBe(false);
  });

  it("returns false with identical frames", () => {
    const gray = buildFrames(40, true, 123, true);
    const { found } = findMark(gray, W, H, INNER);
    expect(found).toBe(false);
  });
});

describe("regionFor", () => {
  it("clamps correctly", () => {
    const r = regionFor({ x: 50, y: 85, w: 20, h: 20 }, 100, 100);
    expect(r).not.toBeNull();
    if (r) {
      expect(r.y + r.h).toBe(100);
      expect(r.inner.y1 - r.inner.y0).toBe(15);
    }
  });

  it("returns null for small box", () => {
    expect(regionFor({ x: 10, y: 10, w: 4, h: 4 }, 100, 100)).toBeNull();
  });

  it("handles large frame", () => {
    const r = regionFor({ x: 500, y: 652, w: 350, h: 54 }, 1280, 720);
    expect(r).toEqual({
      x: 492,
      y: 644,
      w: 366,
      h: 70,
      inner: { x0: 8, y0: 8, x1: 358, y1: 62 },
    });
  });
});

describe("sampleFps", () => {
  it("calculates fps", () => {
    expect(sampleFps(115)).toBe(2.09);
    expect(sampleFps(10)).toBe(8);
    expect(sampleFps(2000)).toBe(0.5);
    expect(sampleFps(0)).toBe(8);
  });
});

describe("fullMask", () => {
  it("copies mask to frame", () => {
    const region = { x: 10, y: 10, w: 20, h: 20, inner: { x0: 0, y0: 0, x1: 20, y1: 20 } };
    const mask = new Uint8Array(20 * 20);
    mask[0] = 255;
    const full = fullMask(mask, region, 100, 100);
    expect(full[10 * 100 + 10]).toBe(255);
    expect(full[0]).toBe(0);
  });
});

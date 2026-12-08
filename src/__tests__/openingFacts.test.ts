import { describe, it, expect } from "vitest";
import { isBlackPixels, snapToStills, blackStillTimes } from "@/lib/coach/openingFacts";
import type { Still } from "@/lib/coach/grabFrames";

describe("isBlackPixels", () => {
  it("returns true for all black pixels", () => {
    // 100 pixels, all black (0,0,0,255)
    const rgba = new Uint8ClampedArray(100 * 4).fill(0);
    for (let i = 3; i < rgba.length; i += 4) {
      rgba[i] = 255;
    }
    expect(isBlackPixels(rgba)).toBe(true);
  });

  it("returns false for all white pixels", () => {
    // 100 pixels, all white (255,255,255,255)
    const rgba = new Uint8ClampedArray(100 * 4).fill(255);
    expect(isBlackPixels(rgba)).toBe(false);
  });

  it("returns true when 1% of pixels are bright", () => {
    // 100 pixels. 1 bright pixel, 99 black.
    // Bright pixel luminance > 32. Let's use (255, 255, 255).
    // Black pixel luminance <= 32. Let's use (0, 0, 0).
    const rgba = new Uint8ClampedArray(100 * 4).fill(0);
    for (let i = 3; i < rgba.length; i += 4) {
      rgba[i] = 255;
    }
    // Make first pixel bright
    rgba[0] = 255;
    rgba[1] = 255;
    rgba[2] = 255;
    // 1/100 = 1% bright. 1% < 2% -> true
    expect(isBlackPixels(rgba)).toBe(true);
  });

  it("returns false when 5% of pixels are bright", () => {
    // 100 pixels. 5 bright pixels, 95 black.
    const rgba = new Uint8ClampedArray(100 * 4).fill(0);
    for (let i = 3; i < rgba.length; i += 4) {
      rgba[i] = 255;
    }
    // Make first 5 pixels bright
    for (let i = 0; i < 5; i++) {
      rgba[i * 4] = 255;
      rgba[i * 4 + 1] = 255;
      rgba[i * 4 + 2] = 255;
    }
    // 5/100 = 5% bright. 5% >= 2% -> false
    expect(isBlackPixels(rgba)).toBe(false);
  });

  it("returns false for empty input", () => {
    expect(isBlackPixels([])).toBe(false);
    expect(isBlackPixels(new Uint8ClampedArray(0))).toBe(false);
  });
});

describe("snapToStills", () => {
  it("snaps times to nearest still time within 0.3s and drops others", () => {
    const times = [0.4, 1.1, 7];
    const stillTimes = [0, 0.5, 1, 2];
    // 0.4 -> nearest 0.5 (diff 0.1 <= 0.3) -> 0.5
    // 1.1 -> nearest 1.0 (diff 0.1 <= 0.3) -> 1.0
    // 7 -> nearest 2.0 (diff 5.0 > 0.3) -> dropped
    expect(snapToStills(times, stillTimes)).toEqual([0.5, 1]);
  });

  it("returns distinct ascending results", () => {
    const times = [0.4, 0.6, 1.1];
    const stillTimes = [0.5, 1.0];
    // 0.4 -> 0.5
    // 0.6 -> 0.5
    // 1.1 -> 1.0
    // Result should be [0.5, 1.0]
    expect(snapToStills(times, stillTimes)).toEqual([0.5, 1]);
  });

  it("drops times with no still within 0.3s", () => {
    const times = [5];
    const stillTimes = [0, 1];
    expect(snapToStills(times, stillTimes)).toEqual([]);
  });
});

describe("blackStillTimes", () => {
  it("returns [] in node environment", async () => {
    const stills: Still[] = [{ time: 0, jpeg: "fake" }];
    // In node environment, document and Image are undefined
    expect(await blackStillTimes(stills)).toEqual([]);
  });
});

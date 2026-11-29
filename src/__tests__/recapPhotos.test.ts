import { describe, it, expect } from "vitest";
import { panFor } from "@/lib/recap/photos";

describe("panFor", () => {
  it("pans a 1600x1200 photo in a 1080x1920 frame", () => {
    const imageWidth = 1600;
    const imageHeight = 1200;
    const frameWidth = 1080;
    const frameHeight = 1920;
    const seconds = 2;

    const scale = Math.max(frameWidth / imageWidth, frameHeight / imageHeight);
    // scale = Math.max(1080/1600, 1920/1200) = Math.max(0.675, 1.6) = 1.6
    expect(scale).toBeCloseTo(1.6);

    const spare = (imageWidth * scale - frameWidth) / 2 / frameWidth;
    // spare = (1600 * 1.6 - 1080) / 2 / 1080 = (2560 - 1080) / 2160 = 1480 / 2160
    expect(spare).toBeCloseTo((2560 - 1080) / 2 / 1080);

    const reach = spare * 0.85;

    const result = panFor(imageWidth, imageHeight, frameWidth, frameHeight, seconds);
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ t: 0, x: reach, y: 0 });
    expect(result[1]).toEqual({ t: seconds, x: -reach, y: 0 });
  });

  it("does not move a 1080x1920 photo in a 1080x1920 frame", () => {
    const imageWidth = 1080;
    const imageHeight = 1920;
    const frameWidth = 1080;
    const frameHeight = 1920;
    const seconds = 2;

    const scale = Math.max(frameWidth / imageWidth, frameHeight / imageHeight);
    // scale = Math.max(1, 1) = 1
    expect(scale).toBe(1);

    const spare = (imageWidth * scale - frameWidth) / 2 / frameWidth;
    // spare = (1080 * 1 - 1080) / 2 / 1080 = 0
    expect(spare).toBe(0);

    const result = panFor(imageWidth, imageHeight, frameWidth, frameHeight, seconds);
    expect(result).toEqual([{ t: 0, x: 0, y: 0 }]);
  });

  it("returns static for bad sizes", () => {
    expect(panFor(0, 100, 100, 100, 2)).toEqual([{ t: 0, x: 0, y: 0 }]);
    expect(panFor(100, 0, 100, 100, 2)).toEqual([{ t: 0, x: 0, y: 0 }]);
    expect(panFor(100, 100, 0, 100, 2)).toEqual([{ t: 0, x: 0, y: 0 }]);
    expect(panFor(100, 100, 100, 0, 2)).toEqual([{ t: 0, x: 0, y: 0 }]);
    expect(panFor(-1, 100, 100, 100, 2)).toEqual([{ t: 0, x: 0, y: 0 }]);
  });
});

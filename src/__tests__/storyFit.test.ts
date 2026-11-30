import { describe, expect, it } from "vitest";
import {
  bandColour,
  blankRuns,
  chooseCuts,
  flatBackground,
  layoutStrips,
  needsStoryFit,
  type Pixels,
  type Rgb,
} from "@/lib/media/storyFit";

function makePixels(width: number, height: number, colour: Rgb): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = colour[0];
    data[i * 4 + 1] = colour[1];
    data[i * 4 + 2] = colour[2];
    data[i * 4 + 3] = 255;
  }
  return { data, width, height };
}

function paintRow(p: Pixels, y: number, colour: Rgb): void {
  for (let x = 0; x < p.width; x++) {
    const i = (y * p.width + x) * 4;
    p.data[i] = colour[0];
    p.data[i + 1] = colour[1];
    p.data[i + 2] = colour[2];
    p.data[i + 3] = 255;
  }
}

describe("needsStoryFit", () => {
  it("is true for a near-square flyer into 9:16", () => {
    expect(needsStoryFit(1179, 1168, 1080, 1920)).toBe(true);
  });

  it("is false for an exact 9:16 source", () => {
    expect(needsStoryFit(1080, 1920, 1080, 1920)).toBe(false);
  });
});

describe("flatBackground", () => {
  it("returns the colour for a flat border", () => {
    const p = makePixels(20, 20, [250, 250, 250]);
    expect(flatBackground(p)).toEqual([250, 250, 250]);
  });

  it("returns null when half the border is another colour", () => {
    const p = makePixels(20, 20, [250, 250, 250]);
    for (let x = 0; x < p.width; x++) {
      const i = (1 * p.width + x) * 4;
      p.data[i] = 0;
      p.data[i + 1] = 0;
      p.data[i + 2] = 0;
    }
    expect(flatBackground(p)).toBeNull();
  });
});

describe("bandColour", () => {
  it("averages every pixel and darkens by 0.55", () => {
    const p = makePixels(4, 4, [200, 100, 40]);
    expect(bandColour(p)).toEqual([110, 55, 22]);
  });

  it("averages mixed pixels", () => {
    const data = new Uint8ClampedArray(2 * 4);
    data[0] = 0; data[1] = 0; data[2] = 0; data[3] = 255;
    data[4] = 200; data[5] = 200; data[6] = 200; data[7] = 255;
    expect(bandColour({ data, width: 2, height: 1 })).toEqual([55, 55, 55]);
  });

  it("returns black for an empty picture", () => {
    expect(bandColour({ data: new Uint8ClampedArray(0), width: 0, height: 0 })).toEqual([0, 0, 0]);
  });
});

describe("blankRuns", () => {
  it("finds runs of blank rows", () => {
    const p = makePixels(10, 10, [250, 250, 250]);
    paintRow(p, 3, [0, 0, 0]);
    paintRow(p, 4, [0, 0, 0]);
    expect(blankRuns(p, [250, 250, 250])).toEqual([
      [0, 2],
      [5, 9],
    ]);
  });
});

describe("chooseCuts", () => {
  it("skips edge runs and a cut too close to a bigger one", () => {
    const height = 1000;
    const runs: Array<[number, number]> = [
      [0, 10],
      [100, 110],
      [115, 125],
      [990, 999],
    ];
    const cuts = chooseCuts(runs, height);
    expect(cuts).toEqual([{ row: 105, size: 11 }]);
  });
});

describe("layoutStrips", () => {
  it("lays out strips without overlap for a near-square flyer", () => {
    const cuts = [
      { row: 150, size: 10 },
      { row: 402, size: 10 },
      { row: 933, size: 10 },
    ];
    const { strips } = layoutStrips(1179, 1168, cuts, 1080, 1920);

    let prevEnd = -1;
    for (const s of strips) {
      expect(s.dy).toBeGreaterThanOrEqual(prevEnd);
      expect(s.dy).toBeGreaterThanOrEqual(0);
      expect(s.dy + s.dh).toBeLessThanOrEqual(1920);
      prevEnd = s.dy + s.dh;
    }

    const sumSh = strips.reduce((acc, s) => acc + s.sh, 0);
    expect(sumSh).toBe(1168);
  });

  it("gives dx > 0 and one strip for a tall source", () => {
    const { dx, strips } = layoutStrips(500, 2000, [], 1080, 1920);
    expect(dx).toBeGreaterThan(0);
    expect(strips).toHaveLength(1);
  });
});

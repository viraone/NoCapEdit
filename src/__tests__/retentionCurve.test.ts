import { describe, it, expect } from "vitest";
import { traceCurve, biggestDrops, type Box, type Point } from "@/lib/edit/retentionCurve";

function createImage(width: number, height: number): { data: Uint8ClampedArray; width: number; height: number } {
  const data = new Uint8ClampedArray(width * height * 4);
  // Fill with white
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 255;
    data[i + 1] = 255;
    data[i + 2] = 255;
    data[i + 3] = 255;
  }
  return { data, width, height };
}

function setPixel(img: { data: Uint8ClampedArray; width: number; height: number }, x: number, y: number, r: number, g: number, b: number) {
  const idx = (y * img.width + x) * 4;
  img.data[idx] = r;
  img.data[idx + 1] = g;
  img.data[idx + 2] = b;
  img.data[idx + 3] = 255;
}

describe("traceCurve", () => {
  it("follows a red line on white background", () => {
    const width = 100;
    const height = 50;
    const img = createImage(width, height);
    const box: Box = { x: 0, y: 0, w: width, h: height };

    // Draw a red line from (0, 10) to (99, 40)
    for (let x = 0; x < width; x++) {
      const y = Math.round(10 + (x / (width - 1)) * 30);
      setPixel(img, x, y, 255, 0, 0);
      // Pale pink fill below
      for (let fillY = y + 1; fillY < height; fillY++) {
        setPixel(img, x, fillY, 255, 200, 200);
      }
    }

    const points = traceCurve(img, box);
    expect(points.length).toBeGreaterThan(0);

    // Check that points roughly follow the line
    for (const p of points) {
      const expectedY = 1 - (10 + p.x * 30) / (height - 1);
      expect(p.y).toBeCloseTo(expectedY, 1);
    }
  });

  it("ignores grey grid lines", () => {
    const width = 100;
    const height = 50;
    const img = createImage(width, height);
    const box: Box = { x: 0, y: 0, w: width, h: height };

    // Draw a grey grid line at y=5
    for (let x = 0; x < width; x++) {
      setPixel(img, x, 5, 128, 128, 128);
    }

    // Draw a red line at y=20
    for (let x = 0; x < width; x++) {
      setPixel(img, x, 20, 255, 0, 0);
    }

    const points = traceCurve(img, box);
    expect(points.length).toBeGreaterThan(0);

    // All points should be near y=20, not y=5
    for (const p of points) {
      const expectedY = 1 - 20 / (height - 1);
      expect(p.y).toBeCloseTo(expectedY, 1);
    }
  });
});

describe("biggestDrops", () => {
  it("returns [] for fewer than 2 points", () => {
    const points: Point[] = [{ x: 0, y: 0.5 }];
    const drops = biggestDrops(points, 10);
    expect(drops).toEqual([]);
  });

  it("returns [] for duration <= 0", () => {
    const points: Point[] = [
      { x: 0, y: 0.5 },
      { x: 1, y: 0.5 }
    ];
    const drops = biggestDrops(points, 0);
    expect(drops).toEqual([]);
  });

  it("finds a steep drop", () => {
    // Create points with a steep drop between x=0.4 and x=0.6
    const points: Point[] = [];
    for (let i = 0; i <= 100; i++) {
      const x = i / 100;
      let y = 0.5;
      if (x >= 0.4 && x <= 0.6) {
        y = 0.5 - (x - 0.4) * 2.5; // Drop from 0.5 to 0.0 over 0.2 range
      } else if (x > 0.6) {
        y = 0.0;
      }
      points.push({ x, y });
    }

    const duration = 10;
    const window = 1.5;
    const drops = biggestDrops(points, duration, 3, window);

    expect(drops.length).toBeGreaterThan(0);
    // The drop should be around t=4s to t=6s (x=0.4 to x=0.6)
    const drop = drops[0];
    expect(drop.to - drop.from).toBeLessThanOrEqual(2);
    expect(drop.from).toBeGreaterThanOrEqual(3.5);
    expect(drop.to).toBeLessThanOrEqual(6.5);
    expect(drop.lost).toBeGreaterThan(3);
  });

  it("returns [] for a flat line", () => {
    const points: Point[] = [];
    for (let i = 0; i <= 100; i++) {
      const x = i / 100;
      points.push({ x, y: 0.5 });
    }

    const duration = 10;
    const drops = biggestDrops(points, duration, 3, 1.5);
    expect(drops).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { changedBounds, changedContrast } from "@/lib/coach/coverPixels";

function grey(width: number, height: number, v: number): Uint8ClampedArray {
  const arr = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    arr[i * 4] = v;
    arr[i * 4 + 1] = v;
    arr[i * 4 + 2] = v;
    arr[i * 4 + 3] = 255;
  }
  return arr;
}

function paint(arr: Uint8ClampedArray, width: number, x: number, y: number, r: number, g: number, b: number): void {
  const i = (y * width + x) * 4;
  arr[i] = r;
  arr[i + 1] = g;
  arr[i + 2] = b;
  arr[i + 3] = 255;
}

describe("changedBounds", () => {
  it("returns the bounding box of changed pixels as fractions", () => {
    const width = 4;
    const height = 3;
    const without = grey(width, height, 128);
    const withTitle = grey(width, height, 128);
    paint(withTitle, width, 1, 1, 255, 255, 255);
    paint(withTitle, width, 2, 1, 255, 255, 255);

    const result = changedBounds(without, withTitle, width, height, undefined, 1);
    expect(result).not.toBeNull();
    expect(result!.count).toBe(2);
    expect(result!.rect.x0).toBeCloseTo(0.25, 5);
    expect(result!.rect.y0).toBeCloseTo(1 / 3, 5);
    expect(result!.rect.x1).toBeCloseTo(0.75, 5);
    expect(result!.rect.y1).toBeCloseTo(2 / 3, 5);
  });

  it("returns null for identical arrays", () => {
    const width = 4;
    const height = 3;
    const without = grey(width, height, 128);
    const withTitle = grey(width, height, 128);

    expect(changedBounds(without, withTitle, width, height, undefined, 1)).toBeNull();
  });

  it("returns null when fewer changed pixels than minCount", () => {
    const width = 4;
    const height = 3;
    const without = grey(width, height, 128);
    const withTitle = grey(width, height, 128);
    paint(withTitle, width, 1, 1, 255, 255, 255);
    paint(withTitle, width, 2, 1, 255, 255, 255);

    expect(changedBounds(without, withTitle, width, height)).toBeNull();
  });

  it("returns null when change is smaller than threshold", () => {
    const width = 10;
    const height = 10;
    const without = grey(width, height, 128);
    const withTitle = grey(width, height, 138);

    expect(changedBounds(without, withTitle, width, height, undefined, 1)).toBeNull();
  });
});

describe("changedContrast", () => {
  it("returns null for identical arrays", () => {
    const width = 4;
    const height = 3;
    const without = grey(width, height, 128);
    const withTitle = grey(width, height, 128);

    expect(changedContrast(without, withTitle, width, height, undefined, 1)).toBeNull();
  });

  it("returns null when fewer changed pixels than minCount", () => {
    const width = 4;
    const height = 3;
    const without = grey(width, height, 128);
    const withTitle = grey(width, height, 128);
    paint(withTitle, width, 1, 1, 255, 255, 255);
    paint(withTitle, width, 2, 1, 255, 255, 255);

    expect(changedContrast(without, withTitle, width, height)).toBeNull();
  });

  it("computes contrast of white over grey 128", () => {
    const width = 4;
    const height = 3;
    const without = grey(width, height, 128);
    const withTitle = grey(width, height, 128);
    paint(withTitle, width, 1, 1, 255, 255, 255);
    paint(withTitle, width, 2, 1, 255, 255, 255);

    const result = changedContrast(without, withTitle, width, height, undefined, 1);
    expect(result).not.toBeNull();
    expect(result).toBeCloseTo(3.95, 1);
  });

  it("computes contrast of black over white", () => {
    const width = 10;
    const height = 10;
    const without = grey(width, height, 255);
    const withTitle = grey(width, height, 255);
    for (let y = 2; y < 8; y++) {
      for (let x = 2; x < 8; x++) {
        paint(withTitle, width, x, y, 0, 0, 0);
      }
    }

    const result = changedContrast(without, withTitle, width, height);
    expect(result).not.toBeNull();
    expect(result).toBeCloseTo(21, 5);
  });

  it("returns null when change is smaller than threshold", () => {
    const width = 10;
    const height = 10;
    const without = grey(width, height, 128);
    const withTitle = grey(width, height, 138);

    expect(changedContrast(without, withTitle, width, height, undefined, 1)).toBeNull();
  });

  it("returns the 75th percentile of contrast ratios", () => {
    const width = 4;
    const height = 2;
    const without = grey(width, height, 128);
    const withTitle = grey(width, height, 128);
    // 6 large changes (white over grey 128)
    paint(withTitle, width, 0, 0, 255, 255, 255);
    paint(withTitle, width, 1, 0, 255, 255, 255);
    paint(withTitle, width, 2, 0, 255, 255, 255);
    paint(withTitle, width, 3, 0, 255, 255, 255);
    paint(withTitle, width, 0, 1, 255, 255, 255);
    paint(withTitle, width, 1, 1, 255, 255, 255);
    // 2 small but over-threshold changes (128 -> 160)
    paint(withTitle, width, 2, 1, 160, 160, 160);
    paint(withTitle, width, 3, 1, 160, 160, 160);

    const result = changedContrast(without, withTitle, width, height, undefined, 1);
    expect(result).not.toBeNull();
    expect(result).toBeCloseTo(3.95, 1);
  });
});

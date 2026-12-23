import { describe, it, expect } from "vitest";
import { boxFromDrag, zoomView } from "@/lib/watermark/dragBox";

describe("boxFromDrag", () => {
  it("computes a box as fractions", () => {
    const box = boxFromDrag({ x: 100, y: 50 }, { x: 20, y: 10 }, 200, 100);
    expect(box).toEqual({ x: 0.1, y: 0.1, w: 0.4, h: 0.4 });
  });

  it("returns null for a 5px drag", () => {
    const box = boxFromDrag({ x: 10, y: 10 }, { x: 15, y: 50 }, 200, 100);
    expect(box).toBeNull();
  });

  it("clamps points outside the picture", () => {
    const box = boxFromDrag({ x: -50, y: -50 }, { x: 300, y: 300 }, 200, 100);
    expect(box).toEqual({ x: 0, y: 0, w: 1, h: 1 });
  });

  it("returns null when width is 0", () => {
    const box = boxFromDrag({ x: 0, y: 0 }, { x: 100, y: 100 }, 0, 100);
    expect(box).toBeNull();
  });
});

describe("zoomView", () => {
  it("computes zoom values", () => {
    const view = zoomView({ x: 0.4, y: 0.9, w: 0.2, h: 0.08 }, 16 / 9);
    expect(view.backgroundSize).toBe("384.62% 500%");
    expect(view.backgroundPosition.split(" ")[1]).toBe("100%");
    expect(view.aspect).toBeCloseTo((0.26 * (16 / 9)) / 0.2);
  });
});

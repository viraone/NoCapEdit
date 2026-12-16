import { describe, expect, it } from "vitest";
import { productInFrame, wordsFix } from "@/lib/coach/wordsSpot";
import type { Framing } from "@/lib/coach/productFrame";

const rectAt = (y: number) => ({ x: 0.2, y: y - 0.05, w: 0.6, h: 0.1 });

const f: Framing = {
  sourceAspect: 16 / 9,
  frameAspect: 9 / 16,
  zoom: 1,
  pan: { x: 0, y: 0 },
};

describe("wordsSpot", () => {
  it("maps the product box into the centre window", () => {
    const r = productInFrame(
      { left: 0.13, right: 0.375, top: 0.21, bottom: 0.42 },
      f
    );
    expect(r).not.toBeNull();
    if (!r) return;
    expect(r.x).toBeCloseTo(0, 3);
    expect(r.y).toBeCloseTo(0.21, 3);
    expect(r.w).toBeCloseTo(0.104, 2);
    expect(r.h).toBeCloseTo(0.21, 3);
  });

  it("returns null for a box entirely left of the window", () => {
    const r = productInFrame({ left: 0, right: 0.1, top: 0, bottom: 1 }, f);
    expect(r).toBeNull();
  });

  it("maps the product box with a pan", () => {
    const fp: Framing = {
      sourceAspect: 16 / 9,
      frameAspect: 9 / 16,
      zoom: 1,
      pan: { x: 0.782, y: 0 },
    };
    const r = productInFrame(
      { left: 0.13, right: 0.375, top: 0.21, bottom: 0.42 },
      fp
    );
    expect(r).not.toBeNull();
    if (!r) return;
    expect(r.x).toBeCloseTo(0.11, 2);
    expect(r.w).toBeCloseTo(0.775, 2);
    expect(r.h).toBeCloseTo(0.21, 3);
  });

  it("reports covered and a clear y when words overlap the product", () => {
    const product = { x: 0.11, y: 0.21, w: 0.77, h: 0.21 };
    const r = wordsFix(rectAt, 0.32, product);
    expect(r.kind).toBe("covered");
    if (r.kind !== "covered") return;
    const rect = rectAt(r.y);
    const overlapX = Math.max(
      0,
      Math.min(rect.x + rect.w, product.x + product.w) - Math.max(rect.x, product.x)
    );
    const overlapY = Math.max(
      0,
      Math.min(rect.y + rect.h, product.y + product.h) - Math.max(rect.y, product.y)
    );
    expect(overlapX * overlapY).toBe(0);
    expect(rect.y + rect.h).toBeLessThanOrEqual(0.66);
  });

  it("reports ok when words do not overlap the product", () => {
    const product = { x: 0.11, y: 0.21, w: 0.77, h: 0.21 };
    expect(wordsFix(rectAt, 0.55, product).kind).toBe("ok");
  });

  it("reports unknown for a null product", () => {
    expect(wordsFix(rectAt, 0.32, null).kind).toBe("unknown");
  });

  it("reports unknown when no clear spot exists", () => {
    const product = { x: 0, y: 0.1, w: 1, h: 0.65 };
    expect(wordsFix(rectAt, 0.32, product).kind).toBe("unknown");
  });
});

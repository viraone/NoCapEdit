import { describe, expect, it } from "vitest";
import { boxInside, type Framing } from "@/lib/coach/productFrame";
import { productFix, type ProductSight } from "@/lib/coach/productFix";

const clip = {
  width: 1920,
  height: 1080,
  zoom: 1,
  pan: { x: 0, y: 0 },
  reframe: null,
};

const frameAspect = 9 / 16;

describe("productFix", () => {
  it("reports a left cut with the right side, shown share and pan", () => {
    const sight: ProductSight = {
      seen: true,
      left: 0.13,
      right: 0.375,
      top: 0.21,
      bottom: 0.42,
    };
    const r = productFix(clip, frameAspect, sight);
    expect(r.kind).toBe("cut");
    if (r.kind !== "cut") return;
    expect(r.side).toBe("left");
    expect(r.text).toContain("14% of it shows");
    expect(r.pan.x).toBeCloseTo(0.782, 3);
    expect(r.pan.y).toBeCloseTo(0, 6);
  });

  it("reports ok for a fully visible box", () => {
    const sight: ProductSight = {
      seen: true,
      left: 0.4,
      right: 0.6,
      top: 0.3,
      bottom: 0.5,
    };
    expect(productFix(clip, frameAspect, sight).kind).toBe("ok");
  });

  it("reports a right cut with a negative pan", () => {
    const sight: ProductSight = {
      seen: true,
      left: 0.9,
      right: 1,
      top: 0.3,
      bottom: 0.5,
    };
    const r = productFix(clip, frameAspect, sight);
    expect(r.kind).toBe("cut");
    if (r.kind !== "cut") return;
    expect(r.side).toBe("right");
    expect(r.pan.x).toBeCloseTo(-1.0802, 3);
  });

  it("reports toowide for a box wider than the frame", () => {
    const sight: ProductSight = {
      seen: true,
      left: 0.1,
      right: 0.9,
      top: 0.3,
      bottom: 0.5,
    };
    expect(productFix(clip, frameAspect, sight).kind).toBe("toowide");
  });

  it("reports unknown for unseen or null sight", () => {
    expect(productFix(clip, frameAspect, { seen: false }).kind).toBe("unknown");
    expect(productFix(clip, frameAspect, null).kind).toBe("unknown");
  });

  it("reports unknown when the clip reframes a person", () => {
    const sight: ProductSight = {
      seen: true,
      left: 0.13,
      right: 0.375,
      top: 0.21,
      bottom: 0.42,
    };
    const reframing = { ...clip, reframe: {} as never };
    expect(productFix(reframing, frameAspect, sight).kind).toBe("unknown");
  });

  it("reports unknown for a zero-width clip", () => {
    const sight: ProductSight = {
      seen: true,
      left: 0.13,
      right: 0.375,
      top: 0.21,
      bottom: 0.42,
    };
    const zero = { ...clip, width: 0 };
    expect(productFix(zero, frameAspect, sight).kind).toBe("unknown");
  });

  it("the returned pan makes the left box fully visible", () => {
    const sight: ProductSight = {
      seen: true,
      left: 0.13,
      right: 0.375,
      top: 0.21,
      bottom: 0.42,
    };
    const r = productFix(clip, frameAspect, sight);
    expect(r.kind).toBe("cut");
    if (r.kind !== "cut") return;
    const f: Framing = {
      sourceAspect: 1920 / 1080,
      frameAspect: 9 / 16,
      zoom: 1,
      pan: r.pan,
    };
    expect(boxInside(sight, f)).toBe(true);
  });
});

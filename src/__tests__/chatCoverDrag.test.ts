import { describe, expect, it } from "vitest";
import { dragFraction, movedCoverPos, nudgedCoverPos } from "@/lib/coach/coverDrag";

describe("movedCoverPos", () => {
  it("moves by the drag fractions", () => {
    const result = movedCoverPos({ x: 0.5, y: 0.68 }, 0.1, -0.2);
    expect(result.x).toBeCloseTo(0.6);
    expect(result.y).toBeCloseTo(0.48);
  });

  it("snaps x to the middle when the drag lands within 0.02 of it", () => {
    expect(movedCoverPos({ x: 0.5, y: 0.5 }, 0.01, 0)).toEqual({ x: 0.5, y: 0.5 });
  });

  it("clamps x to 1 when dragged past the right edge", () => {
    expect(movedCoverPos({ x: 0.5, y: 0.5 }, 0.9, 0).x).toBe(1);
  });

  it("clamps y to 1 when dragged past the bottom edge", () => {
    expect(movedCoverPos({ x: 0.5, y: 0.5 }, 0, 2).y).toBe(1);
  });

  it("clamps y to 0 when dragged past the top edge", () => {
    expect(movedCoverPos({ x: 0.5, y: 0.5 }, 0, -2).y).toBe(0);
  });

  it("returns the start back when dragged back to it", () => {
    const start = { x: 0.3, y: 0.7 };
    const result = movedCoverPos(movedCoverPos(start, 0.1, -0.1), -0.1, 0.1);
    expect(result.x).toBeCloseTo(start.x);
    expect(result.y).toBeCloseTo(start.y);
  });
});

describe("dragFraction", () => {
  it("divides the moved pixels by the displayed pixels", () => {
    expect(dragFraction(16, 160)).toBeCloseTo(0.1);
  });

  it("returns 0 when the displayed size is zero", () => {
    expect(dragFraction(5, 0)).toBe(0);
  });

  it("returns 0 when the displayed size is negative", () => {
    expect(dragFraction(5, -10)).toBe(0);
  });

  it("returns 0 when the displayed size is not finite", () => {
    expect(dragFraction(5, Infinity)).toBe(0);
    expect(dragFraction(5, NaN)).toBe(0);
  });

  it("keeps the sign of a negative move", () => {
    expect(dragFraction(-8, 200)).toBeCloseTo(-0.04);
  });
});

describe("nudgedCoverPos", () => {
  it("moves left by 1%", () => {
    expect(nudgedCoverPos({ x: 0.5, y: 0.68 }, "ArrowLeft", false)).toEqual({ x: 0.49, y: 0.68 });
  });

  it("moves down by 5% when big", () => {
    expect(nudgedCoverPos({ x: 0.5, y: 0.68 }, "ArrowDown", true)).toEqual({ x: 0.5, y: 0.73 });
  });

  it("clamps to 1 when nudged past the right edge", () => {
    expect(nudgedCoverPos({ x: 0.99, y: 0.5 }, "ArrowRight", true)).toEqual({ x: 1, y: 0.5 });
  });

  it("does not snap to the middle", () => {
    expect(nudgedCoverPos({ x: 0.5, y: 0.68 }, "ArrowLeft", false)!.x).toBe(0.49);
  });

  it("returns null for any other key", () => {
    expect(nudgedCoverPos({ x: 0.5, y: 0.68 }, "a", false)).toBeNull();
  });

  it("returns to the original when nudged left then right", () => {
    const start = { x: 0.5, y: 0.68 };
    const left = nudgedCoverPos(start, "ArrowLeft", false)!;
    const back = nudgedCoverPos(left, "ArrowRight", false)!;
    expect(back.x).toBeCloseTo(start.x, 4);
    expect(back.y).toBeCloseTo(start.y, 4);
  });
});

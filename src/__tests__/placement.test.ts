import { describe, expect, it } from "vitest";
import { clampPan, computePlacement, freePanLimit, panLimit } from "@/lib/models/placement";

const frame = { width: 1080, height: 1920 };
const source = { width: 1920, height: 1080 };

describe("panLimit", () => {
  it("a wide video in a tall frame can move sideways but not up or down", () => {
    const lim = panLimit(source, 1, frame);
    expect(lim.y).toBeCloseTo(0, 6);
    expect(lim.x).toBeCloseTo((1920 * (1920 / 1080) - 1080) / 2 / 1080, 6);
  });

  it("gives finite numbers for a source with no size yet", () => {
    const lim = panLimit({ width: 0, height: 0 }, 1, frame);
    expect(Number.isFinite(lim.x)).toBe(true);
    expect(Number.isFinite(lim.y)).toBe(true);
  });
});

describe("clampPan", () => {
  it("leaves a pan inside the limit alone", () => {
    expect(clampPan({ x: 0.2, y: 0 }, source, 1, frame)).toEqual({ x: 0.2, y: 0 });
  });
});

describe("computePlacement", () => {
  it("can be slid down to leave a background strip at the top", () => {
    const p = computePlacement(source, { zoom: 1, pan: { x: 0, y: 0.3 } }, frame);
    expect(p.dy).toBeCloseTo(576, 6);
    expect(p.dy + p.dh).toBeGreaterThan(1920);
  });

  it("stops once half the picture is out of the frame", () => {
    const lim = freePanLimit(source, 1, frame);
    const p = computePlacement(source, { zoom: 1, pan: { x: 5, y: 0 } }, frame);
    expect(p.dx).toBeCloseTo((1080 - p.dw) / 2 + lim.x * 1080, 6);
    expect(p.dx).toBeCloseTo(540, 6);
    const q = computePlacement(source, { zoom: 1, pan: { x: -5, y: 0 } }, frame);
    expect(q.dx).toBeCloseTo((1080 - q.dw) / 2 - lim.x * 1080, 6);
    expect(q.dx + q.dw).toBeCloseTo(540, 6);
  });

  it("zoomed out: at least half the smaller of picture and frame stays in view", () => {
    for (const pan of [{ x: 3, y: 3 }, { x: -3, y: -3 }]) {
      const p = computePlacement(source, { zoom: 0.5, pan }, frame);
      const overlapX = Math.min(p.dx + p.dw, 1080) - Math.max(p.dx, 0);
      const overlapY = Math.min(p.dy + p.dh, 1920) - Math.max(p.dy, 0);
      expect(overlapX).toBeGreaterThanOrEqual(Math.min(p.dw, 1080) / 2 - 1e-6);
      expect(overlapY).toBeGreaterThanOrEqual(Math.min(p.dh, 1920) / 2 - 1e-6);
    }
  });

  it("zoomed far out: the picture still overlaps the frame", () => {
    const p = computePlacement(source, { zoom: 0.5, pan: { x: 3, y: -3 } }, { width: 1920, height: 1080 });
    const overlapX = Math.min(p.dx + p.dw, 1920) - Math.max(p.dx, 0);
    const overlapY = Math.min(p.dy + p.dh, 1080) - Math.max(p.dy, 0);
    expect(overlapX).toBeGreaterThan(0);
    expect(overlapY).toBeGreaterThan(0);
  });
});

describe("freePanLimit", () => {
  it("is never smaller than panLimit", () => {
    for (const zoom of [0.5, 1, 1.5, 2]) {
      const free = freePanLimit(source, zoom, frame);
      const lim = panLimit(source, zoom, frame);
      expect(free.x).toBeGreaterThanOrEqual(lim.x - 1e-9);
      expect(free.y).toBeGreaterThanOrEqual(lim.y - 1e-9);
    }
  });

  it("a picture that exactly fits the frame can still be moved", () => {
    const src = { width: 720, height: 1280 };
    const fr = { width: 1080, height: 1920 };
    const lim = panLimit(src, 1, fr);
    const free = freePanLimit(src, 1, fr);
    expect(lim.x).toBeCloseTo(0, 6);
    expect(lim.y).toBeCloseTo(0, 6);
    expect(free.x).toBeCloseTo(0.5, 6);
    expect(free.y).toBeCloseTo(0.5, 6);
    const p = computePlacement(src, { zoom: 1, pan: { x: 0.2, y: -0.1 } }, fr);
    expect(p.dx).toBeCloseTo(216, 6);
    expect(p.dy).toBeCloseTo(-192, 6);
  });

  it("gives finite numbers for a source with no size yet", () => {
    const lim = freePanLimit({ width: 0, height: 0 }, 1, frame);
    expect(Number.isFinite(lim.x)).toBe(true);
    expect(Number.isFinite(lim.y)).toBe(true);
  });
});

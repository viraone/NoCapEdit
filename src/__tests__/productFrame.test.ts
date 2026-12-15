import { describe, expect, it } from "vitest";
import {
  visibleWindow,
  shownShare,
  boxInside,
  panToShow,
  type Box,
  type Framing,
} from "@/lib/coach/productFrame";

const base: Framing = {
  sourceAspect: 16 / 9,
  frameAspect: 9 / 16,
  zoom: 1,
  pan: { x: 0, y: 0 },
};

describe("visibleWindow", () => {
  it("computes the centre window for a portrait frame over a landscape source", () => {
    const w = visibleWindow(base);
    expect(w.left).toBeCloseTo(0.3418, 3);
    expect(w.right).toBeCloseTo(0.6582, 3);
    expect(w.top).toBeCloseTo(0, 6);
    expect(w.bottom).toBeCloseTo(1, 6);
  });

  it("window width shrinks with zoom", () => {
    const f: Framing = { ...base, zoom: 2 };
    const w = visibleWindow(f);
    expect(w.right - w.left).toBeCloseTo(0.158, 3);
  });

  it("same aspect source and frame gives the full window", () => {
    const f: Framing = {
      sourceAspect: 0.5625,
      frameAspect: 0.5625,
      zoom: 1,
      pan: { x: 0, y: 0 },
    };
    const w = visibleWindow(f);
    expect(w.left).toBeCloseTo(0, 6);
    expect(w.right).toBeCloseTo(1, 6);
    expect(w.top).toBeCloseTo(0, 6);
    expect(w.bottom).toBeCloseTo(1, 6);
  });
});

describe("shownShare", () => {
  it("returns the share of the box inside the window", () => {
    const box: Box = { left: 0.13, right: 0.375, top: 0.21, bottom: 0.42 };
    const w = visibleWindow(base);
    expect(shownShare(box, w)).toBeCloseTo(0.135, 2);
  });

  it("returns 0 for a zero-area box", () => {
    const box: Box = { left: 0.2, right: 0.2, top: 0.1, bottom: 0.5 };
    const w = visibleWindow(base);
    expect(shownShare(box, w)).toBe(0);
  });

  it("returns 1 when fully inside", () => {
    const box: Box = { left: 0.4, right: 0.6, top: 0.3, bottom: 0.5 };
    const w = visibleWindow(base);
    expect(shownShare(box, w)).toBeCloseTo(1, 6);
  });
});

describe("boxInside", () => {
  it("is false for a box off to the left", () => {
    const box: Box = { left: 0.13, right: 0.375, top: 0.21, bottom: 0.42 };
    expect(boxInside(box, base)).toBe(false);
  });

  it("is true for a box inside the centre window", () => {
    const box: Box = { left: 0.4, right: 0.6, top: 0.3, bottom: 0.5 };
    expect(boxInside(box, base)).toBe(true);
  });
});

describe("panToShow", () => {
  it("pans x to centre a left-side box and keeps y", () => {
    const box: Box = { left: 0.13, right: 0.375, top: 0.21, bottom: 0.42 };
    const p = panToShow(box, base);
    expect(p.x).toBeCloseTo(0.782, 3);
    expect(p.y).toBeCloseTo(0, 6);

    const f: Framing = { ...base, pan: p };
    const w = visibleWindow(f);
    expect(w.left).toBeCloseTo(0.0943, 3);
    expect(w.right).toBeCloseTo(0.4107, 3);
    expect(boxInside(box, f)).toBe(true);
  });

  it("clamps to the largest allowed pan at the left edge", () => {
    const box: Box = { left: 0, right: 0.1, top: 0.3, bottom: 0.5 };
    const p = panToShow(box, base);
    expect(p.x).toBeCloseTo(1.0802, 3);
  });

  it("keeps pan when the box is already inside", () => {
    const box: Box = { left: 0.4, right: 0.6, top: 0.3, bottom: 0.5 };
    const p = panToShow(box, base);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.y).toBeCloseTo(0, 6);
  });

  it("pans negative for a right-side box", () => {
    const box: Box = { left: 0.9, right: 1, top: 0.3, bottom: 0.5 };
    const p = panToShow(box, base);
    expect(p.x).toBeCloseTo(-1.0802, 3);
  });

  it("centres a box wider than the window and stays not inside", () => {
    const box: Box = { left: 0.1, right: 0.9, top: 0.3, bottom: 0.5 };
    const p = panToShow(box, base);
    expect(p.x).toBeCloseTo(0, 3);
    const f: Framing = { ...base, pan: p };
    expect(boxInside(box, f)).toBe(false);
  });

  it("clamps to 0 when rx is 1 even if pan was non-zero", () => {
    const f: Framing = {
      sourceAspect: 0.5625,
      frameAspect: 0.5625,
      zoom: 1,
      pan: { x: 0.5, y: 0.5 },
    };
    const box: Box = { left: 0.2, right: 0.4, top: 0.2, bottom: 0.4 };
    const p = panToShow(box, f);
    expect(p.x).toBe(0);
    expect(p.y).toBe(0);
  });
});

import { describe, it, expect } from "vitest";
import { createTextOverlay, createProject, createImageOverlay } from "@/lib/models/project";
import {
  TITLE_LOOKS,
  applyLook,
  lookOf,
  TITLE_SPOT_Y,
  applySpot,
  spotOf,
  stepSize,
  setWholeVideo,
  showsOf,
  titleBySelection,
} from "@/lib/coach/titleEdit";

describe("applyLook / lookOf", () => {
  for (const look of TITLE_LOOKS) {
    it(`detects look "${look.id}" after applyLook`, () => {
      const o = createTextOverlay("title", 0, 5);
      applyLook(o, look.id);
      expect(o.color).toBe(look.color);
      expect(o.background).toBe(look.background);
      expect(lookOf(o)).toBe(look.id);
    });
  }

  it("returns null for other colours", () => {
    const o = createTextOverlay("title", 0, 5);
    o.color = "#abcdef";
    o.background = "#123456";
    expect(lookOf(o)).toBeNull();
  });

  it("compares hex case-insensitively", () => {
    const o = createTextOverlay("title", 0, 5);
    o.color = "#FFFFFF";
    o.background = "#000000";
    expect(lookOf(o)).toBe("black");
  });
});

describe("applySpot / spotOf", () => {
  for (const spot of ["top", "middle", "bottom"] as const) {
    it(`applies and detects spot "${spot}"`, () => {
      const o = createTextOverlay("title", 0, 5);
      o.track = { keyframes: [{ t: 0, x: 0.1, y: 0.1 }], offset: { x: 0.1, y: 0.1 } };
      applySpot(o, spot);
      expect(o.y).toBe(TITLE_SPOT_Y[spot]);
      expect(o.x).toBe(0.5);
      expect(o.track).toBeUndefined();
      expect(spotOf(o)).toBe(spot);
    });
  }

  it("returns null for an off-spot position", () => {
    const o = createTextOverlay("title", 0, 5);
    o.y = 0.5;
    o.x = 0.5;
    expect(spotOf(o)).toBeNull();
  });

  it("returns null when x is off-centre", () => {
    const o = createTextOverlay("title", 0, 5);
    o.y = TITLE_SPOT_Y.top;
    o.x = 0.7;
    expect(spotOf(o)).toBeNull();
  });
});

describe("stepSize", () => {
  it("increments and decrements by 0.004", () => {
    const o = createTextOverlay("title", 0, 5);
    o.fontSize = 0.05;
    stepSize(o, 1);
    expect(o.fontSize).toBe(0.054);
    stepSize(o, -1);
    expect(o.fontSize).toBe(0.05);
  });

  it("clamps at the upper bound", () => {
    const o = createTextOverlay("title", 0, 5);
    o.fontSize = 0.09;
    stepSize(o, 1);
    expect(o.fontSize).toBe(0.09);
  });

  it("clamps at the lower bound", () => {
    const o = createTextOverlay("title", 0, 5);
    o.fontSize = 0.026;
    stepSize(o, -1);
    expect(o.fontSize).toBe(0.026);
  });
});

describe("setWholeVideo / showsOf", () => {
  it("sets whole-video range", () => {
    const o = createTextOverlay("title", 0, 5);
    setWholeVideo(o, 60, true);
    expect(o.start).toBe(0);
    expect(o.end).toBe(60);
    expect(showsOf(o, 60)).toBe("whole");
  });

  it("sets first-5s range", () => {
    const o = createTextOverlay("title", 0, 5);
    setWholeVideo(o, 60, false);
    expect(o.start).toBe(0);
    expect(o.end).toBe(5);
    expect(showsOf(o, 60)).toBe("first");
  });

  it("returns null for other ranges", () => {
    const o = createTextOverlay("title", 0, 5);
    o.start = 1;
    o.end = 10;
    expect(showsOf(o, 60)).toBeNull();
  });
});

describe("titleBySelection", () => {
  it("returns the selected title overlay", () => {
    const o = createTextOverlay("title", 0, 5);
    const p = createProject({ overlays: [o] });
    expect(titleBySelection(p, { kind: "overlay", id: o.id })).toBe(o);
  });

  it("returns null for kind clip", () => {
    const o = createTextOverlay("title", 0, 5);
    const p = createProject({ overlays: [o] });
    expect(titleBySelection(p, { kind: "clip", id: o.id })).toBeNull();
  });

  it("returns null for an unknown id", () => {
    const p = createProject();
    expect(titleBySelection(p, { kind: "overlay", id: "nope" })).toBeNull();
  });

  it("returns null for a non-title overlay", () => {
    const o = createTextOverlay("banner", 0, 5);
    const p = createProject({ overlays: [o] });
    expect(titleBySelection(p, { kind: "overlay", id: o.id })).toBeNull();
  });

  it("returns null for an image overlay", () => {
    const o = createImageOverlay({ assetId: "a", name: "n", aspect: 1 }, 0, 5);
    const p = createProject({ overlays: [o] });
    expect(titleBySelection(p, { kind: "overlay", id: o.id })).toBeNull();
  });

  it("returns null for null selection", () => {
    const p = createProject();
    expect(titleBySelection(p, null)).toBeNull();
  });
});

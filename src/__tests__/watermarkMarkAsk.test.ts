import { describe, expect, it } from "vitest";
import {
  boxForPlace,
  MARK_PLACES,
  useMarkAsk,
} from "@/lib/watermark/markAsk";

describe("boxForPlace", () => {
  it("returns the bottom box for 'bottom'", () => {
    expect(boxForPlace("bottom")).toEqual({
      x: 0.2,
      y: 0.86,
      w: 0.6,
      h: 0.13,
    });
  });

  it("normalizes 'Bottom Right' and 'bottom-right' to bottom_right", () => {
    const expected = { x: 0.59, y: 0.84, w: 0.4, h: 0.15 };
    expect(boxForPlace("Bottom Right")).toEqual(expected);
    expect(boxForPlace("bottom-right")).toEqual(expected);
  });

  it("returns null for unknown values", () => {
    expect(boxForPlace(undefined)).toBeNull();
    expect(boxForPlace(3)).toBeNull();
    expect(boxForPlace("left")).toBeNull();
  });

  it("every place stays inside the picture", () => {
    for (const place of MARK_PLACES) {
      const box = boxForPlace(place);
      expect(box).not.toBeNull();
      if (!box) {
        continue;
      }
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.w).toBeLessThanOrEqual(1);
      expect(box.y + box.h).toBeLessThanOrEqual(1);
    }
  });

  it("returns a new object each call", () => {
    const a = boxForPlace("bottom");
    const b = boxForPlace("bottom");
    expect(a).not.toBe(b);
  });
});

describe("useMarkAsk", () => {
  it("open sets the ask and close clears it", () => {
    useMarkAsk.getState().open("c1", null);
    expect(useMarkAsk.getState().ask).toEqual({ clipId: "c1", box: null });
    useMarkAsk.getState().close();
    expect(useMarkAsk.getState().ask).toBeNull();
  });
});

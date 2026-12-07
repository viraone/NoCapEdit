import { describe, expect, it } from "vitest";
import { cleanLinkPos, stickerTarget } from "../../desktop/lib/stickerPos.mjs";
import { storySlotY } from "../../desktop/lib/phone.mjs";

describe("cleanLinkPos", () => {
  it("returns null for invalid inputs", () => {
    expect(cleanLinkPos(null)).toBeNull();
    expect(cleanLinkPos(undefined)).toBeNull();
    expect(cleanLinkPos("x")).toBeNull();
    expect(cleanLinkPos({})).toBeNull();
    expect(cleanLinkPos({ x: 0.5 })).toBeNull();
    expect(cleanLinkPos({ x: "0.5", y: 0.5 })).toBeNull();
    expect(cleanLinkPos({ x: NaN, y: 0.5 })).toBeNull();
    expect(cleanLinkPos({ x: 0.5, y: Infinity })).toBeNull();
  });

  it("returns valid positions unchanged", () => {
    expect(cleanLinkPos({ x: 0.3, y: 0.4 })).toEqual({ x: 0.3, y: 0.4 });
  });

  it("clamps values outside the limits", () => {
    expect(cleanLinkPos({ x: 0, y: 0 })).toEqual({ x: 0.15, y: 0.12 });
    expect(cleanLinkPos({ x: 2, y: 2 })).toEqual({ x: 0.85, y: 0.86 });
  });

  it("rounds to 3 decimals", () => {
    expect(cleanLinkPos({ x: 0.33333, y: 0.66666 })).toEqual({ x: 0.333, y: 0.667 });
  });
});

describe("stickerTarget", () => {
  const screen = { width: 1080, height: 2424 };

  it("maps positions to screen pixels", () => {
    expect(stickerTarget({ x: 0.5, y: 0 }, screen)).toEqual({ x: 540, y: 142 });
    expect(stickerTarget({ x: 0.25, y: 1 }, screen)).toEqual({ x: 270, y: 2062 });
    expect(stickerTarget({ x: 0.5, y: 0.5 }, screen)).toEqual({ x: 540, y: 1102 });
  });

  it("preview slot heights agree with the phone", () => {
    const slots: [string, number][] = [["top", 0.184], ["middle", 0.506], ["bottom", 0.79]];
    for (const [slot, y] of slots) {
      const target = stickerTarget({ x: 0.5, y }, screen);
      const phoneY = storySlotY(slot, 2424);
      expect(Math.abs(target.y - phoneY)).toBeLessThanOrEqual(25);
    }
  });
});

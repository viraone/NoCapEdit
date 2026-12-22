import { describe, expect, it } from "vitest";
import { createTextOverlay } from "@/lib/models/project";
import {
  STICKER_YELLOW,
  STICKER_INK,
  BAR_RED,
  TAG_MAX,
  stickerLook,
  barLook,
  bannerLookOf,
  cleanTag,
  stickerParts,
  wrapWords,
  balancedMaxWidth,
} from "@/lib/captions/bannerLook";

describe("stickerLook", () => {
  it("applies the sticker look", () => {
    const o = createTextOverlay("banner", 0, 3);
    const text = o.text;
    const start = o.start;
    const end = o.end;
    const y = o.y;
    stickerLook(o);
    expect(o.boxLook).toBe("sticker");
    expect(o.background).toBe(STICKER_YELLOW);
    expect(o.color).toBe(STICKER_INK);
    expect(o.uppercase).toBe(true);
    expect(o.rotation).toBe(-3);
    expect(o.maxWidth).toBe(0.8);
    expect(o.fontSize).toBe(0.036);
    expect(o.text).toBe(text);
    expect(o.start).toBe(start);
    expect(o.end).toBe(end);
    expect(o.y).toBe(y);
  });

  it("keeps a bigger fontSize", () => {
    const o = createTextOverlay("banner", 0, 3);
    o.fontSize = 0.06;
    stickerLook(o);
    expect(o.fontSize).toBe(0.06);
  });

  it("removes wordStyle", () => {
    const o = createTextOverlay("banner", 0, 3);
    o.wordStyle = "shadow-hard-white";
    stickerLook(o);
    expect(o.wordStyle).toBeUndefined();
  });

  it("keeps o.tag", () => {
    const o = createTextOverlay("banner", 0, 3);
    o.tag = "Fresh Air";
    stickerLook(o);
    expect(o.tag).toBe("Fresh Air");
  });
});

describe("barLook", () => {
  it("reverts to the plain bar", () => {
    const o = createTextOverlay("banner", 0, 3);
    stickerLook(o);
    expect(bannerLookOf(o)).toBe("sticker");
    barLook(o);
    expect(o.boxLook).toBeUndefined();
    expect(o.background).toBe(BAR_RED);
    expect(o.color).toBe("#ffffff");
    expect(o.rotation).toBe(0);
    expect(o.maxWidth).toBe(1);
    expect(o.uppercase).toBe(false);
    expect(bannerLookOf(o)).toBe("bar");
  });
});

describe("cleanTag", () => {
  it("collapses whitespace and trims", () => {
    expect(cleanTag("  Fresh \n Air ")).toBe("Fresh Air");
  });

  it("returns empty for empty input", () => {
    expect(cleanTag("")).toBe("");
  });

  it("cuts to TAG_MAX characters", () => {
    const input = "a".repeat(40);
    expect(cleanTag(input).length).toBeLessThanOrEqual(TAG_MAX);
  });
});

describe("stickerParts", () => {
  it("computes geometry for the example", () => {
    const parts = stickerParts({ x: 100, y: 200, w: 400, h: 100 }, 50, 120);
    expect(parts.radius).toBeCloseTo(9);
    expect(parts.shadow.x).toBeCloseTo(106.5);
    expect(parts.shadow.y).toBeCloseTo(206.5);
    expect(parts.shadow.w).toBeCloseTo(400);
    expect(parts.shadow.h).toBeCloseTo(100);
    expect(parts.tagFontPx).toBeCloseTo(22);
    expect(parts.tagRadius).toBeCloseTo(6.6);
    expect(parts.tagBox).not.toBeNull();
    expect(parts.tagBox!.w).toBeCloseTo(150.8);
    expect(parts.tagBox!.h).toBeCloseTo(37.4);
    expect(parts.tagBox!.x).toBeCloseTo(361.7);
    expect(parts.tagBox!.y).toBeCloseTo(286.91);
  });

  it("returns null tagBox for null tagWidth", () => {
    const parts = stickerParts({ x: 100, y: 200, w: 400, h: 100 }, 50, null);
    expect(parts.tagBox).toBeNull();
  });

  it("returns null tagBox for zero tagWidth", () => {
    const parts = stickerParts({ x: 100, y: 200, w: 400, h: 100 }, 50, 0);
    expect(parts.tagBox).toBeNull();
  });
});

describe("wrapWords and balancedMaxWidth", () => {
  const measure = (t: string) => t.length * 10;

  it("greedy wraps leaving a lonely word", () => {
    expect(wrapWords(["ZERO", "SMELL", "IN", "TWO", "DAYS"], measure, 170)).toEqual([
      "ZERO SMELL IN TWO",
      "DAYS",
    ]);
  });

  it("balanced width evens the lines", () => {
    const words = ["ZERO", "SMELL", "IN", "TWO", "DAYS"];
    const w = balancedMaxWidth(words, measure, 170);
    expect(w).toBe(110);
    expect(wrapWords(words, measure, w)).toEqual(["ZERO SMELL", "IN TWO DAYS"]);
  });

  it("one line stays one line", () => {
    expect(balancedMaxWidth(["HELLO", "YOU"], measure, 500)).toBe(500);
  });

  it("empty words returns empty line", () => {
    expect(wrapWords([], measure, 100)).toEqual([""]);
  });

  it("a word wider than maxW gets its own line", () => {
    expect(wrapWords(["SUPERCALIFRAGILISTIC", "OK"], measure, 50)).toEqual([
      "SUPERCALIFRAGILISTIC",
      "OK",
    ]);
  });

  it("balanced width never needs more lines", () => {
    const words = ["NO", "LITTER", "BOX", "SMELL", "NOW."];
    const w = balancedMaxWidth(words, measure, 140);
    expect(wrapWords(words, measure, w).length).toBe(wrapWords(words, measure, 140).length);
  });
});

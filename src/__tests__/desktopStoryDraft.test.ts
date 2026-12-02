import { describe, expect, it } from "vitest";
import { clearlyNoSong, hasStickers } from "../../desktop/lib/storyDraft.mjs";

const node = (desc: string) => ({
  text: "",
  desc,
  id: "",
  cls: "",
  clickable: false,
  x: 0,
  y: 0,
  w: 0,
  h: 0,
});

describe("hasStickers", () => {
  it("is false for an empty screen", () => {
    expect(hasStickers([])).toBe(false);
  });

  it("is false for a Mute volume node", () => {
    expect(hasStickers([node("Mute volume")])).toBe(false);
  });

  it("is true for a plain sticker", () => {
    expect(hasStickers([node("Sticker. Touch and hold to reposition. Use two fingers")])).toBe(true);
  });

  it("is true when the sticker text is preceded by other text", () => {
    expect(hasStickers([node("hello, Sticker. Touch and hold to reposition")])).toBe(true);
  });

  it("is true for a Music Overlay Sticker", () => {
    expect(hasStickers([node("Music Overlay Sticker. Touch and hold to reposition")])).toBe(true);
  });
});

describe("clearlyNoSong", () => {
  it("is true for an Unmute volume node alone", () => {
    expect(clearlyNoSong([node("Unmute volume")])).toBe(true);
  });

  it("is true for Unmute volume beside a link sticker", () => {
    expect(
      clearlyNoSong([node("Unmute volume"), node("Link sticker. Touch and hold to reposition")]),
    ).toBe(true);
  });

  it("is false for an empty screen", () => {
    expect(clearlyNoSong([])).toBe(false);
  });

  it("is false for only a Mute volume node", () => {
    expect(clearlyNoSong([node("Mute volume")])).toBe(false);
  });

  it("is false when a Music Overlay Sticker is present", () => {
    expect(
      clearlyNoSong([
        node("Unmute volume"),
        node("Music Overlay Sticker. Touch and hold to reposition"),
      ]),
    ).toBe(false);
  });
});

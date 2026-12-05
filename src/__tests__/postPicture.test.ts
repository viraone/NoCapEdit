import { describe, expect, it } from "vitest";
import { cropNote, fitPicture, tagNames } from "@/lib/phone/postPicture";

describe("fitPicture", () => {
  it("leaves a small picture alone", () => {
    expect(fitPicture(960, 640)).toEqual({ width: 960, height: 640 });
  });

  it("scales a wide picture down to the max", () => {
    expect(fitPicture(4320, 2880)).toEqual({ width: 2160, height: 1440 });
  });

  it("scales a tall picture down to the max", () => {
    expect(fitPicture(1000, 4000)).toEqual({ width: 540, height: 2160 });
  });
});

describe("cropNote", () => {
  it("is empty for a 960x640 picture", () => {
    expect(cropNote(960, 640)).toBe("");
  });

  it("is empty at exactly 1.91:1", () => {
    expect(cropNote(191, 100)).toBe("");
  });

  it("is empty at exactly 3:4", () => {
    expect(cropNote(3, 4)).toBe("");
  });

  it("warns for a wide picture", () => {
    expect(cropNote(200, 100)).toBe("Instagram will crop the sides of this picture: it is wider than 1.91:1.");
  });

  it("warns for a tall picture", () => {
    expect(cropNote(1080, 1920)).toBe("Instagram will crop the top and bottom of this picture: it is taller than 3:4.");
  });
});

describe("tagNames", () => {
  it("splits, strips @, drops empties and duplicates, keeps order", () => {
    expect(tagNames("@a, b  @bad!name a")).toEqual(["a", "b", "bad!name"]);
  });

  it("keeps invalid-looking names and does not limit the count", () => {
    const many = Array.from({ length: 20 }, (_, i) => `u${i}`).join(", ");
    expect(tagNames(many)).toHaveLength(20);
  });
});

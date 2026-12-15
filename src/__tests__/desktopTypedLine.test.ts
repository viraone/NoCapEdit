import { describe, it, expect } from "vitest";
import { goodScreen, parsePiecesReply } from "../../desktop/lib/pickPieces.mjs";

describe("goodScreen", () => {
  it("returns true for valid problem-naming questions", () => {
    expect(goodScreen("Does your house smell like the litter box?")).toBe(true);
    expect(goodScreen("Litter box smell: does this work?")).toBe(true);
    expect(goodScreen("Does the cat smell?")).toBe(true);
  });

  it("returns false for 9-word question", () => {
    expect(goodScreen("Does the cat in the house smell like the litter box?")).toBe(false);
  });

  it("returns false if it names the product", () => {
    expect(goodScreen("Does a litter box air purifier work?")).toBe(false);
    expect(goodScreen("Does the purifier remove odor?")).toBe(false);
  });

  it("returns false if it contains a claim word", () => {
    expect(goodScreen("Is the best litter box smell gone?")).toBe(false);
  });

  it("returns false if it contains the misspelling", () => {
    expect(goodScreen("Does purified air stop litter smell?")).toBe(false);
  });

  it("returns false if no question mark", () => {
    expect(goodScreen("Does it smell.")).toBe(false);
  });

  it("returns false if too short", () => {
    expect(goodScreen("Smell?")).toBe(false);
  });

  it("returns false if too long", () => {
    const longLine = "Does " + "a".repeat(60) + " smell?";
    expect(goodScreen(longLine)).toBe(false);
  });

  it("returns false for non-string input", () => {
    expect(goodScreen(undefined)).toBe(false);
    expect(goodScreen(5)).toBe(false);
  });
});

describe("parsePiecesReply screen fallback", () => {
  it("falls back to default question if screen names the product", () => {
    const ask = {
      lines: [
        { start: 0, end: 2, text: "The cat is here." },
        { start: 2, end: 4, text: "It smells bad." },
      ],
      min: 2,
      max: 10,
      about: "About the cat",
    };
    const content = '{"pieces":[[1,2]],"screen":"Does a litter box air purifier work?","why":"test"}';
    const result = parsePiecesReply(content, ask);
    expect(result).not.toBeNull();
    expect(result!.screenWords).toBe("Does your house smell like the litter box?");
  });
});

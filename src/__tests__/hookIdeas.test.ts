import { describe, expect, it } from "vitest";
import { hookIdeas } from "@/lib/coach/hookIdeas";

describe("hookIdeas", () => {
  it("returns [] for undefined", () => {
    expect(hookIdeas(undefined, false)).toEqual([]);
  });

  it("trims and collapses spaces", () => {
    const banners = [{ text: "  Hello   world  " }];
    expect(hookIdeas(banners, false)).toEqual(["Hello world"]);
  });

  it("drops a 9-word line and keeps an 8-word line", () => {
    const banners = [
      { text: "one two three four five six seven eight nine" },
      { text: "one two three four five six seven eight" },
    ];
    expect(hookIdeas(banners, false)).toEqual(["one two three four five six seven eight"]);
  });

  it("drops risky claim when tiktok is true and keeps when false", () => {
    const banners = [{ text: "We completely eliminate litter smell" }];
    expect(hookIdeas(banners, true)).toEqual([]);
    expect(hookIdeas(banners, false)).toEqual(["We completely eliminate litter smell"]);
  });

  it("deduplicates case-insensitively, keeping the first", () => {
    const banners = [{ text: "Box Smell?" }, { text: "box smell?" }];
    expect(hookIdeas(banners, false)).toEqual(["Box Smell?"]);
  });

  it("keeps at most 3 good lines", () => {
    const banners = [
      { text: "Line one" },
      { text: "Line two" },
      { text: "Line three" },
      { text: "Line four" },
      { text: "Line five" },
    ];
    expect(hookIdeas(banners, false)).toEqual(["Line one", "Line two", "Line three"]);
  });
});

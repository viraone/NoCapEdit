import { describe, expect, it } from "vitest";
import {
  isOpeningTitleFix,
  oneTitleFix,
  chosenTitleOnScreen,
} from "@/lib/coach/oneTitleFix";

describe("isOpeningTitleFix", () => {
  it("returns true for a title fix with time under 3 seconds", () => {
    expect(
      isOpeningTitleFix(
        "Change the on-screen words at 0:00.0 to 'Taiwanese Mom: I'm undepotable' to match the strongest punchline in the clip.",
      ),
    ).toBe(true);
  });

  it("returns true for another title fix with time under 3 seconds", () => {
    expect(
      isOpeningTitleFix(
        "Change the on-screen words at 0:00.0 to 'Taiwanese Mom: 14yo twins' to highlight the specific family dynamic.",
      ),
    ).toBe(true);
  });

  it("returns true for a banner with quoted text and no time", () => {
    expect(isOpeningTitleFix('Add a banner that says "Wait for it"')).toBe(true);
  });

  it("returns false for captions without quoted phrase", () => {
    expect(isOpeningTitleFix("Add captions.")).toBe(false);
  });

  it("returns false for title size change without quoted phrase", () => {
    expect(isOpeningTitleFix("Make the title bigger")).toBe(false);
  });

  it("returns false for on-screen text at 0:15", () => {
    expect(isOpeningTitleFix("Add on-screen text 'wait for it' at 0:15")).toBe(false);
  });

  it("returns false for cut instruction with apostrophe", () => {
    expect(isOpeningTitleFix("Cut the first 2 seconds, don't open on silence")).toBe(false);
  });
});

describe("oneTitleFix", () => {
  it("keeps non-title fixes always", () => {
    const fixes = ["Add captions.", "Change the on-screen words at 0:00.0 to 'Hello'"];
    const result = oneTitleFix(fixes, () => false, false);
    expect(result).toEqual(["Add captions.", "Change the on-screen words at 0:00.0 to 'Hello'"]);
  });

  it("keeps done title fixes", () => {
    const fixes = ["Change the on-screen words at 0:00.0 to 'Hello'"];
    const result = oneTitleFix(fixes, () => true, false);
    expect(result).toEqual(["Change the on-screen words at 0:00.0 to 'Hello'"]);
  });

  it("drops all non-done title fixes when titleChosen is true", () => {
    const fixes = [
      "Change the on-screen words at 0:00.0 to 'Hello'",
      "Add a banner that says \"Wait for it\"",
    ];
    const result = oneTitleFix(fixes, () => false, true);
    expect(result).toEqual([]);
  });

  it("drops all non-done title fixes when any title fix is done", () => {
    const fixes = [
      "Change the on-screen words at 0:00.0 to 'Hello'",
      "Add a banner that says \"Wait for it\"",
    ];
    const result = oneTitleFix(fixes, (f) => f.includes("Hello"), false);
    expect(result).toEqual(["Change the on-screen words at 0:00.0 to 'Hello'"]);
  });

  it("keeps only the first non-done title fix when none are done and titleChosen is false", () => {
    const fixes = [
      "Change the on-screen words at 0:00.0 to 'Hello'",
      "Add a banner that says \"Wait for it\"",
    ];
    const result = oneTitleFix(fixes, () => false, false);
    expect(result).toEqual(["Change the on-screen words at 0:00.0 to 'Hello'"]);
  });

  it("preserves order of non-title fixes", () => {
    const fixes = [
      "Add captions.",
      "Change the on-screen words at 0:00.0 to 'Hello'",
      "Make the title bigger",
      "Add a banner that says \"Wait for it\"",
    ];
    const result = oneTitleFix(fixes, () => false, false);
    expect(result).toEqual([
      "Add captions.",
      "Change the on-screen words at 0:00.0 to 'Hello'",
      "Make the title bigger",
    ]);
  });

  it("keeps original order when title fix is first", () => {
    const H = "Change the on-screen words at 0:00.0 to 'Hello'";
    const result = oneTitleFix([H, "Add captions."], () => false, false);
    expect(result).toEqual([H, "Add captions."]);
  });

  it("keeps done title fix and non-title fixes, drops other title fixes", () => {
    const A = "add_title at 0:00.0 with text 'PC Literature' to clarify the topic immediately.";
    const B = "add_title at 0:14.0 with text 'Huckleberry Finn' to highlight the specific subject of the joke.";
    const C = "Cut the quiet gap at 0:20.0.";
    const fixes = [A, B, C];
    const result = oneTitleFix(fixes, (f) => f === A, false);
    expect(result).toEqual([A, C]);
    expect(result).not.toContain(B);
  });

  it("keeps first non-done title fix and non-title fixes, drops other title fixes", () => {
    const A = "add_title at 0:00.0 with text 'PC Literature' to clarify the topic immediately.";
    const B = "add_title at 0:14.0 with text 'Huckleberry Finn' to highlight the specific subject of the joke.";
    const C = "Cut the quiet gap at 0:20.0.";
    const fixes = [A, B, C];
    const result = oneTitleFix(fixes, () => false, false);
    expect(result).toEqual([A, C]);
    expect(result).not.toContain(B);
  });
});

describe("chosenTitleOnScreen", () => {
  it("returns true when applied title appears in on-screen text", () => {
    expect(chosenTitleOnScreen(["Hello World"], ["Hello World"])).toBe(true);
  });

  it("returns true with whitespace normalization", () => {
    expect(chosenTitleOnScreen(["Hello   World"], ["Hello World"])).toBe(true);
  });

  it("returns true with line breaks normalized", () => {
    expect(chosenTitleOnScreen(["Hello World"], ["Hello\nWorld"])).toBe(true);
  });

  it("returns true ignoring case", () => {
    expect(chosenTitleOnScreen(["hello world"], ["Hello World"])).toBe(true);
  });

  it("returns false when no match", () => {
    expect(chosenTitleOnScreen(["Hello"], ["Goodbye"])).toBe(false);
  });

  it("returns false for empty strings", () => {
    expect(chosenTitleOnScreen([""], ["Hello"])).toBe(false);
    expect(chosenTitleOnScreen(["Hello"], [""])).toBe(false);
    expect(chosenTitleOnScreen([""], [""])).toBe(false);
  });

  it("returns true when applied title is substring of on-screen text", () => {
    expect(chosenTitleOnScreen(["Hello"], ["Hello World"])).toBe(true);
  });
});

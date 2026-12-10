import { describe, expect, it } from "vitest";
import { plainFix } from "@/lib/coach/plainFix";

describe("plainFix", () => {
  it("converts add_title with time and text to plain words", () => {
    const input = "add_title at 0:00.0 with text 'PC Literature' to clarify the topic immediately.";
    const expected = "Add the title 'PC Literature' at the start to clarify the topic immediately.";
    expect(plainFix(input)).toBe(expected);
  });

  it("converts add_title with time and text to plain words (second example)", () => {
    const input = "add_title at 0:14.0 with text 'Huckleberry Finn' to highlight the specific subject of the joke.";
    const expected = "Add the title 'Huckleberry Finn' at the start to highlight the specific subject of the joke.";
    expect(plainFix(input)).toBe(expected);
  });

  it("handles apostrophe in title", () => {
    const input = "add_title with text \"Don't look\"";
    const expected = "Add the title 'Don't look' at the start";
    expect(plainFix(input)).toBe(expected);
  });

  it("handles apostrophe in single-quoted title", () => {
    const input = "add_title at 0:00.0 with text 'Don't look' to tease it.";
    const expected = "Add the title 'Don't look' at the start to tease it.";
    expect(plainFix(input)).toBe(expected);
  });

  it("handles curly single quotes", () => {
    const input = "add_title with text ‘PC Literature’";
    const expected = "Add the title 'PC Literature' at the start";
    expect(plainFix(input)).toBe(expected);
  });

  it("handles curly double quotes", () => {
    const input = "add_title with text “PC Literature”";
    const expected = "Add the title 'PC Literature' at the start";
    expect(plainFix(input)).toBe(expected);
  });

  it("replaces other change types with plain words", () => {
    const input = "cut_start at 0:00.0 to remove silence";
    const expected = "Cut the start at 0:00.0 to remove silence";
    expect(plainFix(input)).toBe(expected);
  });

  it("returns plain sentences unchanged", () => {
    const input = "This is a plain sentence.";
    const expected = "This is a plain sentence.";
    expect(plainFix(input)).toBe(expected);
  });
});

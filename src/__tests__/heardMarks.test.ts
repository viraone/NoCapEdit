import { describe, it, expect } from "vitest";
import { heardMarks } from "@/lib/coach/heardMarks";

describe("heardMarks", () => {
  it("handles extra word at start", () => {
    const result = heardMarks(["odor", "has", "always"], "So odor has always");
    expect(result.before).toEqual([["So"], [], []]);
    expect(result.changed).toEqual([null, null, null]);
    expect(result.tail).toEqual([]);
  });

  it("handles changed word", () => {
    const result = heardMarks(["hello", "world"], "helo world");
    expect(result.changed).toEqual(["helo", null]);
    expect(result.before).toEqual([[], []]);
    expect(result.tail).toEqual([]);
  });

  it("handles extra words at end", () => {
    const result = heardMarks(["one"], "one two three");
    expect(result.before).toEqual([[]]);
    expect(result.changed).toEqual([null]);
    expect(result.tail).toEqual(["two", "three"]);
  });

  it("handles empty heard string", () => {
    const result = heardMarks(["a", "b"], "");
    expect(result.before).toEqual([[], []]);
    expect(result.changed).toEqual([null, null]);
    expect(result.tail).toEqual([]);
  });
});

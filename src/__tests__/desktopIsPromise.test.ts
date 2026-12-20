import { describe, expect, it } from "vitest";
import { isPromise } from "../../desktop/lib/storyFind.mjs";

describe("isPromise", () => {
  it("returns true for promises", () => {
    expect(isPromise("After an hour you should notice the smell is less.")).toBe(true);
    expect(isPromise("It will stop the odor.")).toBe(true);
    expect(isPromise("You'll see a difference.")).toBe(true);
    expect(isPromise("It's going to help.")).toBe(true);
  });

  it("returns false for non-promises", () => {
    expect(isPromise("It doesn't smell like cats in here.")).toBe(false);
    expect(isPromise("I can't smell anything anymore.")).toBe(false);
    expect(isPromise("The smell was gone in a day.")).toBe(false);
    expect(isPromise("")).toBe(false);
  });

  it("returns false for undefined", () => {
    expect(isPromise(undefined as never)).toBe(false);
  });
});

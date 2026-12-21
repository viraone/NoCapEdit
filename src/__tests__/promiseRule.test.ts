import { describe, expect, it } from "vitest";
import { isPromise } from "../../desktop/lib/storyFind.mjs";
import { isPromiseText } from "../lib/coach/promiseRule";

describe("isPromiseText", () => {
  const promises = [
    "You'll notice the smell is gone within a day.",
    "It will take care of the odor.",
    "You should notice a difference.",
    "It's going to change your life.",
    "You are going to love it."
  ];

  const nonPromises = [
    "It was extremely noticeable to everyone in the house.",
    "I can't smell anything on her house anymore.",
    "We use 2.5 pounds of activated carbon."
  ];

  it("returns true for made-up promises", () => {
    for (const s of promises) {
      expect(isPromiseText(s)).toBe(true);
    }
  });

  it("returns false for made-up non-promises", () => {
    for (const s of nonPromises) {
      expect(isPromiseText(s)).toBe(false);
    }
  });

  it("agrees with the desktop copy for promises", () => {
    for (const s of promises) {
      expect(isPromiseText(s)).toBe(isPromise(s));
    }
  });

  it("agrees with the desktop copy for non-promises", () => {
    for (const s of nonPromises) {
      expect(isPromiseText(s)).toBe(isPromise(s));
    }
  });
});

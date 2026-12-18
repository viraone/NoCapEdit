import { describe, it, expect } from "vitest";
import { bareWord, keyWordIndex, keyWordAfterEdit } from "@/lib/captions/keyWord";

describe("bareWord", () => {
  it("ignores punctuation and case", () => {
    expect(bareWord("Hello,")).toBe("hello");
    expect(bareWord("'World'")).toBe("world");
    expect(bareWord("...test...")).toBe("test");
  });
});

describe("keyWordIndex", () => {
  it("prefers the stored index over an earlier duplicate", () => {
    const tokens = ["the", "cat", "the", "dog"];
    const kw = { text: "the", index: 2 };
    expect(keyWordIndex(tokens, kw)).toBe(2);
  });

  it("falls back to the first match when the index is wrong", () => {
    const tokens = ["the", "cat", "the", "dog"];
    const kw = { text: "the", index: 5 };
    expect(keyWordIndex(tokens, kw)).toBe(0);
  });

  it("returns -1 when the word is missing", () => {
    const tokens = ["the", "cat"];
    const kw = { text: "dog", index: 0 };
    expect(keyWordIndex(tokens, kw)).toBe(-1);
  });

  it("returns -1 when keyWord is null or empty", () => {
    expect(keyWordIndex(["a"], null)).toBe(-1);
    expect(keyWordIndex(["a"], { text: "", index: 0 })).toBe(-1);
  });
});

describe("keyWordAfterEdit", () => {
  it("keeps the key word when corrected in place", () => {
    const before = "Joe Smit said";
    const after = "Joe Smith said";
    const kw = { text: "Smit", index: 1 };
    const result = keyWordAfterEdit(before, after, kw);
    expect(result).toEqual({ text: "Smith", index: 1 });
  });

  it("keeps the key word when moved by an inserted word", () => {
    const before = "Hello world";
    const after = "Hello big world";
    const kw = { text: "world", index: 1 };
    const result = keyWordAfterEdit(before, after, kw);
    expect(result).toEqual({ text: "world", index: 2 });
  });

  it("returns null when the key word is deleted", () => {
    const before = "Hello world";
    const after = "Hello";
    const kw = { text: "world", index: 1 };
    const result = keyWordAfterEdit(before, after, kw);
    expect(result).toBeNull();
  });
});

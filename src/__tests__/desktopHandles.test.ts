import { describe, expect, it } from "vitest";
import { handlesSettings, peopleFrom, remembering } from "../../desktop/lib/handles.mjs";

describe("handlesSettings", () => {
  const key40 = "a".repeat(40);

  it("accepts an https url and a 40-character key", () => {
    const text = JSON.stringify({ url: "https://example.com/api", key: key40 });
    expect(handlesSettings(text)).toEqual({ url: "https://example.com/api", key: key40 });
  });

  it("returns null for not JSON", () => {
    expect(handlesSettings("not json")).toBeNull();
  });

  it("returns null for an http url", () => {
    const text = JSON.stringify({ url: "http://example.com/api", key: key40 });
    expect(handlesSettings(text)).toBeNull();
  });

  it("returns null for a url with user:password@", () => {
    const text = JSON.stringify({ url: "https://user:pass@example.com/api", key: key40 });
    expect(handlesSettings(text)).toBeNull();
  });

  it("returns null for a key shorter than 32", () => {
    const text = JSON.stringify({ url: "https://example.com/api", key: "a".repeat(31) });
    expect(handlesSettings(text)).toBeNull();
  });

  it("returns null for a key containing a space", () => {
    const text = JSON.stringify({ url: "https://example.com/api", key: "a".repeat(20) + " " + "b".repeat(20) });
    expect(handlesSettings(text)).toBeNull();
  });

  it("returns null for a missing key", () => {
    const text = JSON.stringify({ url: "https://example.com/api" });
    expect(handlesSettings(text)).toBeNull();
  });
});

describe("peopleFrom", () => {
  it("lowercases handles", () => {
    expect(peopleFrom([{ name: "Alice", handle: "Alice" }])).toEqual([{ name: "Alice", handle: "alice" }]);
  });

  it("drops invalid handles", () => {
    expect(peopleFrom([{ name: "A", handle: "a b" }])).toEqual([]);
    expect(peopleFrom([{ name: "A", handle: "" }])).toEqual([]);
    expect(peopleFrom([{ name: "A", handle: "a".repeat(31) }])).toEqual([]);
  });

  it("keeps one entry per handle with the first name winning", () => {
    expect(peopleFrom([
      { name: "First", handle: "alice" },
      { name: "Second", handle: "alice" },
    ])).toEqual([{ name: "First", handle: "alice" }]);
  });

  it("strips control characters from names", () => {
    expect(peopleFrom([{ name: "A\u0001B", handle: "alice" }])).toEqual([{ name: "A B", handle: "alice" }]);
  });

  it("returns [] for a non-array", () => {
    expect(peopleFrom(null)).toEqual([]);
    expect(peopleFrom("x")).toEqual([]);
    expect(peopleFrom({})).toEqual([]);
  });
});

describe("remembering", () => {
  it("puts fresh first, then remembered ones not in fresh", () => {
    const fresh = [{ name: "Alice", handle: "alice" }];
    const remembered = [{ name: "Bob", handle: "bob" }];
    expect(remembering(fresh, remembered)).toEqual([
      { name: "Alice", handle: "alice" },
      { name: "Bob", handle: "bob" },
    ]);
  });

  it("keeps the fresh name when a handle is in both", () => {
    const fresh = [{ name: "Fresh", handle: "alice" }];
    const remembered = [{ name: "Old", handle: "alice" }];
    expect(remembering(fresh, remembered)).toEqual([{ name: "Fresh", handle: "alice" }]);
  });
});

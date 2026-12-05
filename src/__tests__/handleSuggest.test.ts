import { describe, expect, it } from "vitest";
import { suggestions, typed, withHandle } from "@/lib/phone/handleSuggest";

describe("typed", () => {
  it("returns the word being typed and what came before", () => {
    expect(typed("@al")).toEqual({ word: "al", before: "" });
    expect(typed("@bob @al")).toEqual({ word: "al", before: "@bob " });
    expect(typed("@bob ")).toEqual({ word: "", before: "@bob " });
  });
});

describe("suggestions", () => {
  const people = Array.from({ length: 10 }, (_, i) => ({ name: `Person ${i}`, handle: `p${i}` }));

  it("returns the first eight in order when the word is empty", () => {
    expect(suggestions(people, "")).toEqual(people.slice(0, 8));
  });

  it("leaves out handles already finished in the box, with or without @, any case", () => {
    const list = [
      { name: "Alice", handle: "alice" },
      { name: "Bob", handle: "bob" },
      { name: "Carol", handle: "carol" },
    ];
    expect(suggestions(list, "@bob ")).toEqual([
      { name: "Alice", handle: "alice" },
      { name: "Carol", handle: "carol" },
    ]);
    expect(suggestions(list, "BOB ")).toEqual([
      { name: "Alice", handle: "alice" },
      { name: "Carol", handle: "carol" },
    ]);
    expect(suggestions(list, "bob, ")).toEqual([
      { name: "Alice", handle: "alice" },
      { name: "Carol", handle: "carol" },
    ]);
  });

  it("matches the start of a handle or of any word of a name before middle matches", () => {
    const list = [
      { name: "Zoe", handle: "zoe" },
      { name: "Alice", handle: "alice" },
      { name: "Bob", handle: "bob" },
      { name: "Al", handle: "al" },
      { name: "Charlie", handle: "charlie" },
    ];
    expect(suggestions(list, "al")).toEqual([
      { name: "Alice", handle: "alice" },
      { name: "Al", handle: "al" },
    ]);
    expect(suggestions(list, "bo")).toEqual([
      { name: "Bob", handle: "bob" },
    ]);
  });

  it("returns [] when nothing matches", () => {
    const list = [{ name: "Alice", handle: "alice" }];
    expect(suggestions(list, "zzz")).toEqual([]);
  });

  it("returns [] when fifteen handles are already finished", () => {
    const list = Array.from({ length: 20 }, (_, i) => ({ name: `P${i}`, handle: `p${i}` }));
    const text = Array.from({ length: 15 }, (_, i) => `@p${i}`).join(" ") + " ";
    expect(suggestions(list, text)).toEqual([]);
  });
});

describe("withHandle", () => {
  it("writes the handle into the box", () => {
    expect(withHandle("", "bob")).toBe("@bob ");
    expect(withHandle("al", "alice")).toBe("@alice ");
    expect(withHandle("@bob al", "alice")).toBe("@bob @alice ");
    expect(withHandle("@bob ", "alice")).toBe("@bob @alice ");
    expect(withHandle("@bob, al", "alice")).toBe("@bob @alice ");
  });
});

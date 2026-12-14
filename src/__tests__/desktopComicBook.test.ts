import { describe, expect, it } from "vitest";
import { comicsFrom, handleFor, withConfirmed } from "../../desktop/lib/comicBook.mjs";

type Entry = { name: string; handle: string; city?: string; confirmed?: string };

describe("comicsFrom", () => {
  it("returns null for non-lists", () => {
    expect(comicsFrom("nope")).toBeNull();
    expect(comicsFrom("{}")).toBeNull();
  });
  it("parses one entry", () => {
    const list = comicsFrom('{"comics":[{"name":"A B","handle":"ab"}]}') as Entry[];
    expect(list).toHaveLength(1);
  });
});

describe("handleFor", () => {
  it("finds exact name ignoring case and spaces", () => {
    const book: Entry[] = [{ name: "Alex Morgan", handle: "alexmorgancomedy" }];
    expect(handleFor(book, "  alex   MORGAN ")).toBe("alexmorgancomedy");
  });
  it("returns empty for partial name", () => {
    const book: Entry[] = [{ name: "Alex Morgan", handle: "alexmorgancomedy" }];
    expect(handleFor(book, "Alex")).toBe("");
  });
  it("returns empty for two entries of one name with different handles", () => {
    const book: Entry[] = [
      { name: "A B", handle: "ab" },
      { name: "A B", handle: "ab2" },
    ];
    expect(handleFor(book, "A B")).toBe("");
  });
});

describe("withConfirmed", () => {
  it("replaces same name and keeps others", () => {
    const book: Entry[] = [
      { name: "A B", handle: "ab" },
      { name: "C D", handle: "cd" },
    ];
    const next = withConfirmed(book, [{ name: "A B", handle: "ab2" }], "2024-01-01") as Entry[];
    expect(next.find((c: Entry) => c.name === "A B")?.handle).toBe("ab2");
    expect(next.find((c: Entry) => c.name === "C D")?.handle).toBe("cd");
  });
  it("returns same array for empty or bad handle", () => {
    const book: Entry[] = [{ name: "A B", handle: "ab" }];
    expect(withConfirmed(book, [{ name: "A B", handle: "" }], "d")).toBe(book);
    expect(withConfirmed(book, [{ name: "A B", handle: "bad handle" }], "d")).toBe(book);
  });
  it("returns same array for unchanged handle", () => {
    const book: Entry[] = [{ name: "A B", handle: "ab" }];
    expect(withConfirmed(book, [{ name: "A B", handle: "ab" }], "d")).toBe(book);
  });
});

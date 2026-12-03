import { describe, expect, it, vi } from "vitest";
import {
  cleanHandle,
  stripMentions,
  tagLine,
  savedHandles,
  rememberHandle,
  tagRows,
  type TagRow,
} from "@/lib/coach/tagging";

// ── cleanHandle ──────────────────────────────────────────────────────────────

describe("cleanHandle", () => {
  it("strips a leading @", () => {
    expect(cleanHandle("@Some.Comic")).toBe("some.comic");
  });

  it("lowercases capitals", () => {
    expect(cleanHandle("Some.Comic")).toBe("some.comic");
  });

  it("strips trailing dots", () => {
    expect(cleanHandle("some.comic.")).toBe("some.comic");
  });

  it("rejects spaces", () => {
    expect(cleanHandle("some comic")).toBeNull();
  });

  it("rejects a leading dot", () => {
    expect(cleanHandle(".some")).toBeNull();
  });

  it("rejects 31 characters", () => {
    expect(cleanHandle("a".repeat(31))).toBeNull();
  });

  it("rejects empty string", () => {
    expect(cleanHandle("")).toBeNull();
  });
});

// ── stripMentions ────────────────────────────────────────────────────────────

describe("stripMentions", () => {
  it("removes @mention and fixes spacing before punctuation", () => {
    expect(stripMentions("Go see @some.comic, tonight!")).toBe("Go see, tonight!");
  });

  it("leaves text without @ unchanged", () => {
    expect(stripMentions("hello world")).toBe("hello world");
  });

  it("removes fullwidth ＠ mention", () => {
    expect(stripMentions("hi ＠x")).toBe("hi");
  });
});

// ── tagLine ──────────────────────────────────────────────────────────────────

describe("tagLine", () => {
  it("ignores rows with confirmed false even with a valid handle", () => {
    const rows: TagRow[] = [
      { name: "A", handle: "@valid_handle", confirmed: false },
    ];
    expect(tagLine(rows)).toBe("");
  });

  it("skips invalid handles", () => {
    const rows: TagRow[] = [
      { name: "A", handle: "@bad handle", confirmed: true },
    ];
    expect(tagLine(rows)).toBe("");
  });

  it("lists each account once", () => {
    const rows: TagRow[] = [
      { name: "A", handle: "@one", confirmed: true },
      { name: "B", handle: "@one", confirmed: true },
    ];
    expect(tagLine(rows)).toBe("@one");
  });

  it("returns at most 20 tags", () => {
    const rows: TagRow[] = Array.from({ length: 25 }, (_, i) => ({
      name: `Comic${i}`,
      handle: `@handle${i}`,
      confirmed: true,
    }));
    const result = tagLine(rows);
    const tags = result.split(" ");
    expect(tags.length).toBe(20);
  });
});

// ── tagRows ──────────────────────────────────────────────────────────────────

describe("tagRows", () => {
  it("trims names", () => {
    const rows = tagRows(["  Alice  "], {});
    expect(rows[0].name).toBe("Alice");
  });

  it("removes empty names", () => {
    const rows = tagRows(["Alice", "", "  ", "Bob"], {});
    expect(rows.map((r) => r.name)).toEqual(["Alice", "Bob"]);
  });

  it("removes duplicate names", () => {
    const rows = tagRows(["Alice", "Alice", "Bob"], {});
    expect(rows.map((r) => r.name)).toEqual(["Alice", "Bob"]);
  });

  it("fills saved handles by lower-cased name", () => {
    const saved = { alice: "@alice_handle" };
    const rows = tagRows(["Alice"], saved);
    expect(rows[0].handle).toBe("@alice_handle");
  });

  it("every row has confirmed false", () => {
    const rows = tagRows(["Alice", "Bob"], {});
    expect(rows.every((r) => r.confirmed === false)).toBe(true);
  });
});

// ── savedHandles / rememberHandle ────────────────────────────────────────────

describe("savedHandles / rememberHandle", () => {
  const KEY = "reelflow.coach.handles";

  function makeLocalStorage() {
    const store: Record<string, string> = {};
    return {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, value: string) => {
        store[key] = value;
      },
      removeItem: (key: string) => {
        delete store[key];
      },
      clear: () => {
        for (const k of Object.keys(store)) delete store[k];
      },
    };
  }

  it("rememberHandle stores a cleaned handle keyed by lower-cased name", () => {
    const ls = makeLocalStorage();
    vi.stubGlobal("localStorage", ls);

    rememberHandle("Alice", "@Some.Comic");
    const saved = savedHandles();
    expect(saved["alice"]).toBe("some.comic");

    vi.unstubAllGlobals();
  });

  it("rememberHandle ignores empty name", () => {
    const ls = makeLocalStorage();
    vi.stubGlobal("localStorage", ls);

    rememberHandle("", "@valid");
    expect(savedHandles()).toEqual({});

    vi.unstubAllGlobals();
  });

  it("rememberHandle ignores invalid handle", () => {
    const ls = makeLocalStorage();
    vi.stubGlobal("localStorage", ls);

    rememberHandle("Alice", "bad handle");
    expect(savedHandles()).toEqual({});

    vi.unstubAllGlobals();
  });

  it("savedHandles returns {} when localStorage is empty", () => {
    const ls = makeLocalStorage();
    vi.stubGlobal("localStorage", ls);

    expect(savedHandles()).toEqual({});

    vi.unstubAllGlobals();
  });

  it("savedHandles returns {} when localStorage contains invalid JSON", () => {
    const ls = makeLocalStorage();
    ls.setItem(KEY, "not json");
    vi.stubGlobal("localStorage", ls);

    expect(savedHandles()).toEqual({});

    vi.unstubAllGlobals();
  });
});

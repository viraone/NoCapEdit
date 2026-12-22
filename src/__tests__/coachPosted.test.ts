import { describe, it, expect } from "vitest";
import { readPosted, writePosted, daysSince, postedLabel, usePosted } from "@/lib/coach/posted";

function fakeStorage(initial: Record<string, string> = {}): Pick<Storage, "getItem" | "setItem"> {
  const data: Record<string, string> = { ...initial };
  return {
    getItem: (k: string) => (k in data ? data[k] : null),
    setItem: (k: string, v: string) => {
      data[k] = v;
    },
  };
}

describe("readPosted", () => {
  it("missing storage gives {}", () => {
    expect(readPosted(undefined)).toEqual({});
  });

  it("broken JSON gives {}", () => {
    const storage = fakeStorage({ "reelflow.tiktokPosted": "{not json" });
    expect(readPosted(storage)).toEqual({});
  });

  it("an array gives {}", () => {
    const storage = fakeStorage({ "reelflow.tiktokPosted": "[1,2,3]" });
    expect(readPosted(storage)).toEqual({});
  });

  it("drops invalid entries", () => {
    const storage = fakeStorage({
      "reelflow.tiktokPosted": JSON.stringify({ a: 5, b: "x", c: -1, d: null }),
    });
    expect(readPosted(storage)).toEqual({ a: 5 });
  });
});

describe("writePosted", () => {
  it("writes and reads back", () => {
    const storage = fakeStorage();
    const map = { p1: 1000, p2: 2000 };
    writePosted(map, storage);
    expect(readPosted(storage)).toEqual(map);
  });
});

describe("daysSince", () => {
  it("same day is 0", () => {
    const at = new Date(2026, 11, 22, 10, 0).getTime();
    const now = new Date(2026, 11, 22, 14, 0).getTime();
    expect(daysSince(at, now)).toBe(0);
  });

  it("11 PM yesterday to 1 AM today is 1", () => {
    const at = new Date(2026, 11, 21, 23, 0).getTime();
    const now = new Date(2026, 11, 22, 1, 0).getTime();
    expect(daysSince(at, now)).toBe(1);
  });

  it("at after now is 0", () => {
    const at = new Date(2026, 11, 23, 10, 0).getTime();
    const now = new Date(2026, 11, 22, 10, 0).getTime();
    expect(daysSince(at, now)).toBe(0);
  });
});

describe("postedLabel", () => {
  const now = new Date(2026, 11, 22, 10, 0).getTime();

  it("today", () => {
    const at = new Date(2026, 11, 22, 8, 0).getTime();
    expect(postedLabel(at, now)).toBe("Posted today");
  });

  it("yesterday", () => {
    const at = new Date(2026, 11, 21, 8, 0).getTime();
    expect(postedLabel(at, now)).toBe("Posted yesterday");
  });

  it("two days earlier", () => {
    const at = new Date(2026, 11, 20, 8, 0).getTime();
    expect(postedLabel(at, now)).toBe("Posted on Dec 20");
  });

  it("a year earlier", () => {
    const at = new Date(2025, 11, 22, 8, 0).getTime();
    expect(postedLabel(at, now)).toBe("Posted on Dec 22, 2025");
  });
});

describe("usePosted", () => {
  it("mark and unmark", () => {
    usePosted.getState().mark("p1", 1000);
    expect(usePosted.getState().posted.p1).toBe(1000);
    usePosted.getState().unmark("p1");
    expect(usePosted.getState().posted.p1).toBeUndefined();
  });
});

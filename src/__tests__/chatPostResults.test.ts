import { describe, expect, it, vi } from "vitest";
import {
  loadPosts,
  parseCount,
  parsePercent,
  parseSeconds,
  postRates,
  rateLines,
  removePost,
  savePost,
  type PostResult,
} from "@/lib/coach/postResults";

function makeStore() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => {
      map.clear();
    },
  };
}

function basePost(over: Partial<PostResult> = {}): PostResult {
  return {
    id: "p1",
    projectId: null,
    name: "Post",
    hook: "Hook",
    postedAt: "2026-12-03T19:30",
    lengthSec: null,
    views: null,
    reach: null,
    avgWatchSec: null,
    skipPercent: null,
    likes: null,
    comments: null,
    sends: null,
    saves: null,
    follows: null,
    savedAt: "2026-12-03",
    ...over,
  };
}

describe("parseCount", () => {
  it("parses plain, comma, k, m", () => {
    expect(parseCount("1,234")).toBe(1234);
    expect(parseCount("1.2K")).toBe(1200);
    expect(parseCount("1.2k")).toBe(1200);
    expect(parseCount("3.4M")).toBe(3400000);
    expect(parseCount("87")).toBe(87);
    expect(parseCount(" 0 ")).toBe(0);
  });
  it("rejects junk", () => {
    expect(parseCount("")).toBeNull();
    expect(parseCount("abc")).toBeNull();
    expect(parseCount("-5")).toBeNull();
    expect(parseCount("12%")).toBeNull();
  });
});

describe("parseSeconds", () => {
  it("parses seconds, decimals, suffixes, clock, m/s", () => {
    expect(parseSeconds("12")).toBe(12);
    expect(parseSeconds("12.5")).toBe(12.5);
    expect(parseSeconds("12s")).toBe(12);
    expect(parseSeconds("12 sec")).toBe(12);
    expect(parseSeconds("0:12")).toBe(12);
    expect(parseSeconds("1:05")).toBe(65);
    expect(parseSeconds("1m 5s")).toBe(65);
  });
  it("rejects junk", () => {
    expect(parseSeconds("")).toBeNull();
    expect(parseSeconds("abc")).toBeNull();
  });
});

describe("parsePercent", () => {
  it("parses with and without %", () => {
    expect(parsePercent("45%")).toBe(45);
    expect(parsePercent("45")).toBe(45);
    expect(parsePercent("45.5 %")).toBe(45.5);
  });
  it("rejects out of range and empty", () => {
    expect(parsePercent("101")).toBeNull();
    expect(parsePercent("-5")).toBeNull();
    expect(parsePercent("")).toBeNull();
  });
});

describe("postRates", () => {
  it("viewers prefers reach then views", () => {
    expect(postRates(basePost({ reach: 1000, views: 500 })).viewers).toBe(1000);
    expect(postRates(basePost({ reach: 0, views: 500 })).viewers).toBe(500);
    expect(postRates(basePost({ reach: 0, views: 0 })).viewers).toBeNull();
    expect(postRates(basePost()).viewers).toBeNull();
  });
  it("watchedPercent may exceed 100", () => {
    expect(postRates(basePost({ avgWatchSec: 54, lengthSec: 100 })).watchedPercent).toBe(54);
    expect(postRates(basePost({ avgWatchSec: 150, lengthSec: 100 })).watchedPercent).toBe(150);
    expect(postRates(basePost({ avgWatchSec: 54, lengthSec: 0 })).watchedPercent).toBeNull();
    expect(postRates(basePost({ avgWatchSec: null, lengthSec: 100 })).watchedPercent).toBeNull();
  });
  it("per100 rounded to 1 decimal", () => {
    const r = postRates(basePost({ reach: 1000, likes: 85, sends: 12, saves: 7, comments: 3 }));
    expect(r.likesPer100).toBe(8.5);
    expect(r.sendsPer100).toBe(1.2);
    expect(r.savesPer100).toBe(0.7);
    expect(r.commentsPer100).toBe(0.3);
  });
});

describe("rateLines", () => {
  it("only known ones, in order", () => {
    const lines = rateLines(
      basePost({ reach: 1200, avgWatchSec: 54, lengthSec: 100, skipPercent: 45, likes: 102, sends: 6, saves: 3, comments: 1 }),
    );
    expect(lines).toEqual([
      { label: "Viewers", value: "1200" },
      { label: "Watched on average", value: "54%" },
      { label: "Skipped early", value: "45%" },
      { label: "Likes per 100 viewers", value: "8.5" },
      { label: "Sends per 100 viewers", value: "0.5" },
      { label: "Saves per 100 viewers", value: "0.3" },
      { label: "Comments per 100 viewers", value: "0.1" },
    ]);
  });
  it("empty when nothing known", () => {
    expect(rateLines(basePost())).toEqual([]);
  });
  it("fullPercent adds Watched to the end after Watched on average", () => {
    const lines = rateLines(
      basePost({ reach: 1200, avgWatchSec: 54, lengthSec: 100, fullPercent: 22 }),
    );
    expect(lines).toEqual([
      { label: "Viewers", value: "1200" },
      { label: "Watched on average", value: "54%" },
      { label: "Watched to the end", value: "22%" },
    ]);
  });
  it("no Watched to the end line when fullPercent is undefined or null", () => {
    const undef = rateLines(basePost({ reach: 1200, avgWatchSec: 54, lengthSec: 100 }));
    expect(undef.some((l) => l.label === "Watched to the end")).toBe(false);
    const nul = rateLines(basePost({ reach: 1200, avgWatchSec: 54, lengthSec: 100, fullPercent: null }));
    expect(nul.some((l) => l.label === "Watched to the end")).toBe(false);
  });
  it("tiktok platform uses Shares per 100 viewers", () => {
    const tiktok = rateLines(basePost({ reach: 1000, sends: 12, platform: "tiktok" }));
    expect(tiktok.some((l) => l.label === "Shares per 100 viewers")).toBe(true);
    expect(tiktok.some((l) => l.label === "Sends per 100 viewers")).toBe(false);
    const ig = rateLines(basePost({ reach: 1000, sends: 12 }));
    expect(ig.some((l) => l.label === "Sends per 100 viewers")).toBe(true);
    expect(ig.some((l) => l.label === "Shares per 100 viewers")).toBe(false);
  });
});

describe("storage", () => {
  it("loadPosts gives [] on missing/broken json and drops entries without string id", () => {
    vi.stubGlobal("localStorage", makeStore());
    expect(loadPosts()).toEqual([]);
    localStorage.setItem("reelflow.coach.posts", "not json");
    expect(loadPosts()).toEqual([]);
    localStorage.setItem("reelflow.coach.posts", JSON.stringify([{ id: "a" }, { name: "x" }, 5, null]));
    expect(loadPosts().map((p) => p.id)).toEqual(["a"]);
  });

  it("savePost replaces by id, sorts newest first, empty postedAt last, caps at 200", () => {
    vi.stubGlobal("localStorage", makeStore());
    const a = savePost(basePost({ id: "a", postedAt: "2026-12-01T10:00" }));
    expect(a.map((p) => p.id)).toEqual(["a"]);
    const b = savePost(basePost({ id: "b", postedAt: "2026-12-02T10:00" }));
    expect(b.map((p) => p.id)).toEqual(["b", "a"]);
    const c = savePost(basePost({ id: "c", postedAt: "" }));
    expect(c.map((p) => p.id)).toEqual(["b", "a", "c"]);
    const c2 = savePost(basePost({ id: "c", postedAt: "2026-12-03T10:00" }));
    expect(c2.map((p) => p.id)).toEqual(["c", "b", "a"]);
    expect(c2.find((p) => p.id === "c")!.postedAt).toBe("2026-12-03T10:00");

    for (let i = 0; i < 250; i++) {
      savePost(basePost({ id: `x${i}`, postedAt: `2026-01-${String(i % 28 + 1).padStart(2, "0")}T10:00` }));
    }
    expect(loadPosts().length).toBe(200);
  });

  it("removePost drops by id", () => {
    vi.stubGlobal("localStorage", makeStore());
    savePost(basePost({ id: "a", postedAt: "2026-12-01T10:00" }));
    savePost(basePost({ id: "b", postedAt: "2026-12-02T10:00" }));
    const after = removePost("a");
    expect(after.map((p) => p.id)).toEqual(["b"]);
    expect(removePost("missing").map((p) => p.id)).toEqual(["b"]);
  });
});

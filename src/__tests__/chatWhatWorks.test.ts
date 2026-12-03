import { describe, expect, it } from "vitest";
import { median, whatWorks } from "@/lib/coach/whatWorks";
import type { PostResult } from "@/lib/coach/postResults";

function makePost(overrides: Partial<PostResult> = {}): PostResult {
  return {
    id: "p",
    projectId: null,
    name: "Post",
    hook: "",
    postedAt: "",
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
    ...overrides,
  };
}

describe("median", () => {
  it("returns 0 for empty", () => {
    expect(median([])).toBe(0);
  });
  it("returns the middle for odd length", () => {
    expect(median([5, 1, 3])).toBe(3);
  });
  it("averages the two middles for even length", () => {
    expect(median([1, 2, 4, 5])).toBe(3);
  });
  it("rounds to 1 decimal", () => {
    expect(median([1, 2])).toBe(1.5);
  });
});

describe("whatWorks measure selection", () => {
  it("returns null with note when fewer than 3 posts have any measure", () => {
    const posts = [
      makePost({ id: "a", reach: 100, sends: 5 }),
      makePost({ id: "b", reach: 100, sends: 6 }),
    ];
    const w = whatWorks(posts);
    expect(w.measure).toBeNull();
    expect(w.counted).toBe(0);
    expect(w.findings).toEqual([]);
    expect(w.bestHooks).toEqual([]);
    expect(w.note).toBe(
      "Add the numbers of at least 3 posts (viewers with sends, or length with average watch time) to compare.",
    );
  });

  it("prefers sends when at least 3 posts have sendsPer100", () => {
    const posts = [
      makePost({ id: "a", reach: 100, sends: 5, lengthSec: 20, avgWatchSec: 10 }),
      makePost({ id: "b", reach: 100, sends: 6, lengthSec: 20, avgWatchSec: 10 }),
      makePost({ id: "c", reach: 100, sends: 7, lengthSec: 20, avgWatchSec: 10 }),
    ];
    const w = whatWorks(posts);
    expect(w.measure).toBe("sends");
    expect(w.measureName).toBe("Sends per 100 viewers");
    expect(w.counted).toBe(3);
  });

  it("falls back to watched when sends are fewer than 3 but watched >= 3", () => {
    const posts = [
      makePost({ id: "a", reach: 100, sends: 5, lengthSec: 20, avgWatchSec: 10 }),
      makePost({ id: "b", lengthSec: 20, avgWatchSec: 10 }),
      makePost({ id: "c", lengthSec: 20, avgWatchSec: 10 }),
      makePost({ id: "d", lengthSec: 20, avgWatchSec: 10 }),
    ];
    const w = whatWorks(posts);
    expect(w.measure).toBe("watched");
    expect(w.measureName).toBe("Share watched on average");
    expect(w.counted).toBe(4);
  });
});

describe("whatWorks findings", () => {
  it("groups by length and sorts best first", () => {
    const posts = [
      makePost({ id: "a", reach: 100, sends: 10, lengthSec: 10, postedAt: "2026-12-03T10:00" }),
      makePost({ id: "b", reach: 100, sends: 20, lengthSec: 10, postedAt: "2026-12-03T10:00" }),
      makePost({ id: "c", reach: 100, sends: 1, lengthSec: 40, postedAt: "2026-12-03T10:00" }),
      makePost({ id: "d", reach: 100, sends: 2, lengthSec: 40, postedAt: "2026-12-03T10:00" }),
    ];
    const w = whatWorks(posts);
    const length = w.findings.find((f) => f.id === "length");
    expect(length).toBeDefined();
    expect(length!.groups[0].name).toBe("Under 15 s");
    expect(length!.groups[0].value).toBe(15);
    expect(length!.groups[0].posts).toBe(2);
    expect(length!.verdict).toBe("Under 15 s did best so far (15 from 2 posts).");
  });

  it("groups by posting time", () => {
    const posts = [
      makePost({ id: "a", reach: 100, sends: 10, postedAt: "2026-12-03T08:00" }),
      makePost({ id: "b", reach: 100, sends: 10, postedAt: "2026-12-03T20:00" }),
      makePost({ id: "c", reach: 100, sends: 10, postedAt: "2026-12-03T23:00" }),
    ];
    const w = whatWorks(posts);
    const time = w.findings.find((f) => f.id === "time");
    expect(time).toBeDefined();
    const names = time!.groups.map((g) => g.name);
    expect(names).toContain("Morning");
    expect(names).toContain("Evening");
    expect(names).toContain("Night");
  });

  it("groups by day using local calendar date", () => {
    const posts = [
      makePost({ id: "a", reach: 100, sends: 10, postedAt: "2026-12-03T10:00" }),
      makePost({ id: "b", reach: 100, sends: 10, postedAt: "2026-12-04T10:00" }),
      makePost({ id: "c", reach: 100, sends: 10, postedAt: "2026-12-05T10:00" }),
    ];
    const w = whatWorks(posts);
    const day = w.findings.find((f) => f.id === "day");
    expect(day).toBeDefined();
    const names = day!.groups.map((g) => g.name);
    expect(names).toContain("Thursday");
    expect(names).toContain("Friday");
    expect(names).toContain("Saturday");
  });

  it("gives the not-enough verdict when fewer than two groups have 2 posts", () => {
    const posts = [
      makePost({ id: "a", reach: 100, sends: 10, lengthSec: 10, postedAt: "2026-12-03T10:00" }),
      makePost({ id: "b", reach: 100, sends: 20, lengthSec: 40, postedAt: "2026-12-03T10:00" }),
      makePost({ id: "c", reach: 100, sends: 30, lengthSec: 70, postedAt: "2026-12-03T10:00" }),
    ];
    const w = whatWorks(posts);
    const length = w.findings.find((f) => f.id === "length");
    expect(length!.verdict).toBe(
      "Not enough posts yet to say. At least two groups need 2 posts each.",
    );
  });

  it("skips posts without lengthSec in the length finding", () => {
    const posts = [
      makePost({ id: "a", reach: 100, sends: 10, lengthSec: 10, postedAt: "2026-12-03T10:00" }),
      makePost({ id: "b", reach: 100, sends: 20, lengthSec: 10, postedAt: "2026-12-03T10:00" }),
      makePost({ id: "c", reach: 100, sends: 30, postedAt: "2026-12-03T10:00" }),
    ];
    const w = whatWorks(posts);
    const length = w.findings.find((f) => f.id === "length");
    expect(length!.groups.length).toBe(1);
    expect(length!.groups[0].posts).toBe(2);
  });
});

describe("whatWorks bestHooks and note", () => {
  it("returns up to 3 best hooks by measure value", () => {
    const posts = [
      makePost({ id: "a", name: "A", hook: "h1", reach: 100, sends: 10 }),
      makePost({ id: "b", name: "B", hook: "h2", reach: 100, sends: 30 }),
      makePost({ id: "c", name: "C", hook: "h3", reach: 100, sends: 20 }),
      makePost({ id: "d", name: "D", hook: "h4", reach: 100, sends: 40 }),
      makePost({ id: "e", name: "E", hook: "", reach: 100, sends: 50 }),
    ];
    const w = whatWorks(posts);
    expect(w.bestHooks.length).toBe(3);
    expect(w.bestHooks[0].name).toBe("D");
    expect(w.bestHooks[0].value).toBe(40);
    expect(w.bestHooks[1].name).toBe("B");
    expect(w.bestHooks[2].name).toBe("C");
  });

  it("uses hint note when counted < 10", () => {
    const posts = [
      makePost({ id: "a", reach: 100, sends: 10 }),
      makePost({ id: "b", reach: 100, sends: 20 }),
      makePost({ id: "c", reach: 100, sends: 30 }),
    ];
    const w = whatWorks(posts);
    expect(w.note).toBe("Based on only 3 posts: treat it as a hint, not a rule.");
  });

  it("uses full note when counted >= 10", () => {
    const posts = Array.from({ length: 10 }, (_, i) =>
      makePost({ id: `p${i}`, reach: 100, sends: i + 1 }),
    );
    const w = whatWorks(posts);
    expect(w.note).toBe("Based on 10 posts.");
  });
});

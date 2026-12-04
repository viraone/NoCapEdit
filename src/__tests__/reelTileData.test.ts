import { describe, expect, it } from "vitest";
import {
  reelTileData,
  reelsSummary,
  sortTiles,
  editedAgo,
  shortCount,
  showClock,
  type ReelTileData,
} from "@/lib/reels/tileData";
import type { VideoProject } from "@/lib/models/project";
import type { PostResult } from "@/lib/coach/postResults";

const mockClip = (inPoint: number, outPoint: number, speed = 1) => ({
  id: "clip-1",
  inPoint,
  outPoint,
  speed,
  assetId: "asset-1",
  transition: { type: "none", duration: 0 },
});

const mockProject = (overrides: Record<string, unknown> = {}): VideoProject => {
  const base: Record<string, unknown> = {
    id: "proj-1",
    name: "Test Project",
    clips: [mockClip(0, 10)],
    cues: [],
    updatedAt: 1000000,
    ...overrides,
  };
  return base as unknown as VideoProject;
};

const mockPost = (overrides: Partial<PostResult> = {}): PostResult => {
  const base: Partial<PostResult> = {
    id: "post-1",
    projectId: "proj-1",
    views: 100,
    likes: 10,
    savedAt: "2023-01-01",
    ...overrides,
  };
  return base as unknown as PostResult;
};

describe("reelTileData", () => {
  it("extracts basic fields", () => {
    const p = mockProject({
      reel: { index: 5, title: "  ", score: 8, start: 10, end: 20, hook: "Hook" },
    });
    const data = reelTileData(p, []);
    expect(data.id).toBe("proj-1");
    expect(data.index).toBe(5);
    expect(data.title).toBe("Test Project"); // falls back to name because reel title is blank
    expect(data.score).toBe(8);
    expect(data.empty).toBe(false);
    expect(data.length).toBe(10);
    expect(data.sourceStart).toBe(10);
    expect(data.sourceEnd).toBe(20);
    expect(data.cuts).toBe(0);
  });

  it("calculates opening line and WPM", () => {
    const p = mockProject({
      clips: [mockClip(0, 60)], // 60s duration
      cues: [
        { id: "c1", start: 0, end: 1, text: "one two three four five six seven eight nine ten eleven" },
      ],
    });
    const data = reelTileData(p, []);
    expect(data.openingLine).toBe("one two three four five six seven eight nine ten…");
    expect(data.wordsPerMinute).toBe(11); // 11 words in 60s
    expect(data.firstWordAt).toBe(0);
  });

  it("handles results", () => {
    const p = mockProject();
    const posts = [
      mockPost({ id: "p1", savedAt: "2023-01-01", views: 100, likes: 5 }),
      mockPost({ id: "p2", savedAt: "2023-01-02", views: 200, likes: 10 }),
    ];
    const data = reelTileData(p, posts);
    expect(data.results).toEqual({ views: 200, likes: 10 });
  });
});

describe("reelsSummary", () => {
  it("summarizes items", () => {
    const items: ReelTileData[] = [
      { id: "1", index: 0, title: "A", score: 10, empty: false, length: 10, sourceStart: 0, sourceEnd: 10, openingLine: "", wordsPerMinute: null, firstWordAt: null, cuts: 0, hasCaptionText: false, hashtagCount: 0, results: null, editedAt: 0 },
      { id: "2", index: 1, title: "B", score: 20, empty: false, length: 20, sourceStart: 0, sourceEnd: 20, openingLine: "", wordsPerMinute: null, firstWordAt: null, cuts: 0, hasCaptionText: false, hashtagCount: 0, results: { views: 1, likes: 1 }, editedAt: 0 },
      { id: "3", index: 2, title: "C", score: null, empty: false, length: 30, sourceStart: 0, sourceEnd: 30, openingLine: "", wordsPerMinute: null, firstWordAt: null, cuts: 0, hasCaptionText: false, hashtagCount: 0, results: null, editedAt: 0 },
    ];
    const summary = reelsSummary(items);
    expect(summary.count).toBe(3);
    expect(summary.totalLength).toBe(60);
    expect(summary.averageScore).toBe(15); // (10+20)/2
    expect(summary.withResults).toBe(1);
  });
});

describe("sortTiles", () => {
  const items: ReelTileData[] = [
    { id: "a", index: 0, title: "A", score: 10, empty: false, length: 10, sourceStart: 5, sourceEnd: 15, openingLine: "", wordsPerMinute: null, firstWordAt: null, cuts: 0, hasCaptionText: false, hashtagCount: 0, results: null, editedAt: 0 },
    { id: "b", index: 1, title: "B", score: null, empty: false, length: 20, sourceStart: 2, sourceEnd: 22, openingLine: "", wordsPerMinute: null, firstWordAt: null, cuts: 0, hasCaptionText: false, hashtagCount: 0, results: { views: 1, likes: 1 }, editedAt: 0 },
    { id: "c", index: 2, title: "C", score: 5, empty: false, length: 5, sourceStart: null, sourceEnd: null, openingLine: "", wordsPerMinute: null, firstWordAt: null, cuts: 0, hasCaptionText: false, hashtagCount: 0, results: null, editedAt: 0 },
  ];

  it("sorts by score", () => {
    const sorted = sortTiles(items, "score", false);
    expect(sorted.map((i) => i.id)).toEqual(["a", "c", "b"]); // 10, 5, null
  });

  it("sorts by show", () => {
    const sorted = sortTiles(items, "show", false);
    expect(sorted.map((i) => i.id)).toEqual(["b", "a", "c"]); // 2, 5, null
  });

  it("filters without results", () => {
    const sorted = sortTiles(items, "score", true);
    expect(sorted.map((i) => i.id)).toEqual(["a", "c"]);
  });
});

describe("helpers", () => {
  it("editedAgo", () => {
    const now = 1000000000;
    expect(editedAgo(now - 30000, now)).toBe("just now");
    expect(editedAgo(now - 61000, now)).toBe("1 min ago");
    expect(editedAgo(now - 3600000 * 3, now)).toBe("3 h ago");
    expect(editedAgo(now - 3600000 * 25, now)).toBe("yesterday");
    expect(editedAgo(now - 3600000 * 24 * 12, now)).toBe("12 days ago");
  });

  it("shortCount", () => {
    expect(shortCount(950)).toBe("950");
    expect(shortCount(1200)).toBe("1.2K");
    expect(shortCount(3000)).toBe("3K");
    expect(shortCount(1500000)).toBe("1.5M");
  });

  it("showClock", () => {
    expect(showClock(73.9)).toBe("1:13");
    expect(showClock(0)).toBe("0:00");
    expect(showClock(3725)).toBe("62:05");
  });
});

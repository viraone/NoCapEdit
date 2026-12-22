import { describe, expect, it } from "vitest";
import { tiktokAdvice } from "@/lib/coach/tiktokAdvice";
import { type PostResult } from "@/lib/coach/postResults";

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

function ids(p: PostResult): string[] {
  return tiktokAdvice(p).map((l) => l.id);
}

describe("tiktokAdvice", () => {
  it("nothing known -> []", () => {
    expect(ids(basePost())).toEqual([]);
  });

  it("reach 300 -> few-views", () => {
    expect(ids(basePost({ reach: 300 }))).toEqual(["few-views"]);
  });

  it("reach 2000, lengthSec 40, avgWatchSec 10 -> leave-early, shorter", () => {
    expect(ids(basePost({ reach: 2000, lengthSec: 40, avgWatchSec: 10 }))).toEqual([
      "leave-early",
      "shorter",
    ]);
  });

  it("reach 2000, lengthSec 20, avgWatchSec 10 -> hold-half", () => {
    expect(ids(basePost({ reach: 2000, lengthSec: 20, avgWatchSec: 10 }))).toEqual(["hold-half"]);
  });

  it("reach 2000, lengthSec 20, avgWatchSec 16, fullPercent 35 -> they-stay, strong-finish", () => {
    expect(
      ids(basePost({ reach: 2000, lengthSec: 20, avgWatchSec: 16, fullPercent: 35 })),
    ).toEqual(["they-stay", "strong-finish"]);
  });

  it("fullPercent 10 -> few-finish; fullPercent 20 -> []", () => {
    expect(ids(basePost({ reach: 2000, fullPercent: 10 }))).toEqual(["few-finish"]);
    expect(ids(basePost({ reach: 2000, fullPercent: 20 }))).toEqual([]);
  });

  it("sends 30 -> shared; sends 2 -> not-shared; reach 300 sends 30 -> few-views only", () => {
    expect(ids(basePost({ reach: 2000, sends: 30 }))).toEqual(["shared"]);
    expect(ids(basePost({ reach: 2000, sends: 2 }))).toEqual(["not-shared"]);
    expect(ids(basePost({ reach: 300, sends: 30 }))).toEqual(["few-views"]);
  });

  it("reach 2000, comments 12 -> talking", () => {
    expect(ids(basePost({ reach: 2000, comments: 12 }))).toEqual(["talking"]);
  });

  it("never more than 4", () => {
    expect(
      ids(basePost({ reach: 300, lengthSec: 40, avgWatchSec: 10, fullPercent: 5 })),
    ).toEqual(["few-views", "leave-early", "few-finish", "shorter"]);
  });

  it("leave-early text contains 25%", () => {
    const lines = tiktokAdvice(basePost({ reach: 2000, lengthSec: 40, avgWatchSec: 10 }));
    const line = lines.find((l) => l.id === "leave-early");
    expect(line?.text).toContain("25%");
  });
});

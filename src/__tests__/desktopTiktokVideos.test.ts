import { describe, expect, it } from "vitest";
import {
  applyPublicList,
  downloadArgs,
  firstCaptionLine,
  isVideoId,
  itemsForAccount,
  mergeCatalog,
  parseAccountConfig,
  parseByteRange,
  parsePlaylistJson,
  parseTiktokMediaPath,
  playlistArgs,
  ytDlpMissingMessage,
} from "../../desktop/lib/tiktokVideos.mjs";

describe("desktop tiktokVideos", () => {
  it("validates account config and strips leading @", () => {
    expect(parseAccountConfig('{"account":"@example_user.1"}')).toEqual({ account: "example_user.1" });
    expect(parseAccountConfig('{"account":"brandname"}')).toEqual({ account: "brandname" });
    expect(parseAccountConfig('{"account":"../evil"}')).toBeNull();
    expect(parseAccountConfig('{"account":"bad name"}')).toBeNull();
    expect(parseAccountConfig("{}")).toBeNull();
    expect(parseAccountConfig("not json")).toBeNull();
  });

  it("accepts digits-only video ids and rejects paths or scripts", () => {
    expect(isVideoId("7724413167475985677")).toBe(true);
    expect(isVideoId("123")).toBe(true);
    expect(isVideoId("")).toBe(false);
    expect(isVideoId("abc123")).toBe(false);
    expect(isVideoId("../123")).toBe(false);
    expect(isVideoId("123/456")).toBe(false);
    expect(isVideoId(123)).toBe(false);
  });

  it("parses strict app media paths and rejects mismatches or traversal", () => {
    expect(parseTiktokMediaPath("/tiktok-media/cover/12345.jpg")).toEqual({ kind: "cover", id: "12345", ext: "jpg" });
    expect(parseTiktokMediaPath("/tiktok-media/video/12345.mp4")).toEqual({ kind: "video", id: "12345", ext: "mp4" });
    expect(parseTiktokMediaPath("/tiktok-media/cover/12345.mp4")).toBeNull();
    expect(parseTiktokMediaPath("/tiktok-media/video/../12345.mp4")).toBeNull();
    expect(parseTiktokMediaPath("/tiktok-media/video/abc.mp4")).toBeNull();
  });

  it("parses yt-dlp flat-playlist JSON sorted newest first", () => {
    const raw = JSON.stringify({
      entries: [
        {
          id: "100",
          description: "Older post\nsecond line",
          view_count: 42,
          timestamp: 1700000000,
          thumbnails: [{ id: "cover", url: "https://cdn.example.com/100.jpg" }],
        },
        {
          id: "bad-id",
          description: "Should skip",
          view_count: 99,
          timestamp: 1700000500,
        },
        {
          id: "200",
          title: "Newer post",
          view_count: 150,
          timestamp: 1700001000,
          thumbnails: [{ id: "originCover", url: "https://cdn.example.com/200.jpg" }],
        },
      ],
    });
    const items = parsePlaylistJson(raw, "exampleacct");
    expect(items.map((x) => x.id)).toEqual(["200", "100"]);
    expect(items[0]).toMatchObject({
      id: "200",
      url: "https://www.tiktok.com/@exampleacct/video/200",
      caption: "Newer post",
      viewCount: 150,
      timestamp: 1700001000,
      coverUrl: "https://cdn.example.com/200.jpg",
    });
    expect(firstCaptionLine(items[1].caption)).toBe("Older post");
  });

  it("merges old saved videos with fresh list and marks missing saved ones removed", () => {
    const oldItems = [
      { id: "10", url: "https://www.tiktok.com/@a/video/10", caption: "Old removed", viewCount: 55, timestamp: 100 },
      { id: "20", url: "https://www.tiktok.com/@a/video/20", caption: "Never saved", viewCount: 12, timestamp: 200 },
      { id: "30", url: "https://www.tiktok.com/@a/video/30", caption: "Old cap", viewCount: 80, timestamp: 300 },
    ];
    const freshItems = [
      { id: "30", url: "https://www.tiktok.com/@a/video/30", caption: "Updated cap", viewCount: 120, timestamp: 300, coverUrl: null },
      { id: "40", url: "https://www.tiktok.com/@a/video/40", caption: "Brand new", viewCount: 5, timestamp: 400, coverUrl: null },
    ];
    const merged = mergeCatalog(oldItems, freshItems, new Set(["10", "30"]));
    expect(merged.map((x) => ({ id: x.id, views: x.viewCount, removed: x.removed, saved: x.saved }))).toEqual([
      { id: "40", views: 5, removed: false, saved: false },
      { id: "30", views: 120, removed: false, saved: true },
      { id: "10", views: 55, removed: true, saved: true },
    ]);
  });

  it("parses HTTP byte ranges cleanly", () => {
    expect(parseByteRange("bytes=0-99", 1000)).toEqual({ start: 0, end: 99 });
    expect(parseByteRange("bytes=500-", 1000)).toEqual({ start: 500, end: 999 });
    expect(parseByteRange("bytes=-200", 1000)).toEqual({ start: 800, end: 999 });
    expect(parseByteRange("bytes=1200-1300", 1000)).toBeNull();
    expect(parseByteRange(null, 1000)).toBeNull();
  });

  it("builds a clear missing yt-dlp message", () => {
    expect(ytDlpMissingMessage()).toContain("/opt/homebrew/bin/yt-dlp");
  });

  it("includes --ignore-config in both yt-dlp argument lists", () => {
    expect(playlistArgs("exampleacct")).toContain("--ignore-config");
    expect(downloadArgs("/tmp/out.%(ext)s", "https://www.tiktok.com/@exampleacct/video/1", "/opt/homebrew/bin")).toContain("--ignore-config");
  });

  it("treats an empty TikTok list as a failed read when saved videos exist", () => {
    const stored = {
      account: "acct_one",
      items: [
        { id: "10", url: "https://www.tiktok.com/@acct_one/video/10", caption: "Saved clip", viewCount: 55, timestamp: 100, removed: false },
      ],
    };
    const res = applyPublicList(stored, "acct_one", [], new Set(["10"]));
    expect(res.ok).toBe(false);
    expect(res.error).toBeTruthy();
    expect(res.items).toHaveLength(1);
    expect(res.items[0]).toMatchObject({ id: "10", removed: false, saved: true, viewCount: 55 });
  });

  it("ignores stored videos from another account when tiktok.json changes", () => {
    const stored = {
      account: "old_acct",
      items: [
        { id: "10", url: "https://www.tiktok.com/@old_acct/video/10", caption: "Old clip", viewCount: 55, timestamp: 100, removed: false },
      ],
    };
    expect(itemsForAccount(stored, "new_acct")).toEqual([]);
    const res = applyPublicList(
      stored,
      "new_acct",
      [{ id: "20", url: "https://www.tiktok.com/@new_acct/video/20", caption: "New clip", viewCount: 5, timestamp: 200, coverUrl: null }],
      new Set(["10"]),
    );
    expect(res.ok).toBe(true);
    expect(res.items.map((x) => x.id)).toEqual(["20"]);
  });
});

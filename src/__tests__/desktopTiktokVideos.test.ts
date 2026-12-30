import { describe, expect, it } from "vitest";
import {
  applyPublicList,
  downloadArgs,
  draftFileName,
  firstCaptionLine,
  isVideoId,
  itemsForAccount,
  mergeCatalog,
  parseAccountConfig,
  parseByteRange,
  parsePlaylistJson,
  parsePlaylistResult,
  parseTiktokMediaPath,
  playlistArgs,
  toVisibleItems,
  ytDlpMissingMessage,
} from "../../desktop/lib/tiktokVideos.mjs";
import { createTiktokRefreshController } from "@/lib/tiktok/refreshController";
import type {
  TiktokVideoItem,
  TiktokVideosBridge,
  TiktokVideosListResult,
  TiktokVideosProgress,
  TiktokVideosRefreshResult,
} from "@/lib/tiktok/videosBridge";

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

  it("hides non-public videos from the screen while keeping their entries and restoring them when public again", () => {
    const saved = new Set(["10", "20"]);
    const covers = new Set(["10", "20"]);
    const storedAfterDrop = applyPublicList(
      {
        account: "acct_one",
        items: [
          { id: "10", url: "https://www.tiktok.com/@acct_one/video/10", caption: "First", viewCount: 55, timestamp: 100, removed: false },
          { id: "20", url: "https://www.tiktok.com/@acct_one/video/20", caption: "Second", viewCount: 80, timestamp: 200, removed: false },
        ],
      },
      "acct_one",
      [{ id: "20", url: "https://www.tiktok.com/@acct_one/video/20", caption: "Second", viewCount: 95, timestamp: 200, coverUrl: null }],
      saved,
      { complete: true },
    );
    expect(storedAfterDrop.ok).toBe(true);
    // Index keeps both entries so file and metadata stay intact
    expect(storedAfterDrop.items.map((x) => ({ id: x.id, removed: x.removed, saved: x.saved }))).toEqual([
      { id: "20", removed: false, saved: true },
      { id: "10", removed: true, saved: true },
    ]);
    // Screen shows only the public video (removed one is hidden completely)
    const visibleAfterDrop = toVisibleItems(storedAfterDrop.items, saved, covers);
    expect(visibleAfterDrop.map((x) => x.id)).toEqual(["20"]);

    // When video 10 becomes public again in a later full read, it returns as saved
    const storedAfterReturn = applyPublicList(
      { account: "acct_one", items: storedAfterDrop.items },
      "acct_one",
      [
        { id: "10", url: "https://www.tiktok.com/@acct_one/video/10", caption: "First", viewCount: 62, timestamp: 100, coverUrl: null },
        { id: "20", url: "https://www.tiktok.com/@acct_one/video/20", caption: "Second", viewCount: 101, timestamp: 200, coverUrl: null },
      ],
      saved,
      { complete: true },
    );
    expect(storedAfterReturn.ok).toBe(true);
    const visibleAfterReturn = toVisibleItems(storedAfterReturn.items, saved, covers);
    expect(visibleAfterReturn.map((x) => ({ id: x.id, saved: x.saved, views: x.viewCount }))).toEqual([
      { id: "20", saved: true, views: 101 },
      { id: "10", saved: true, views: 62 },
    ]);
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

  it("never marks videos no longer public on a partly failed or incomplete read", () => {
    const stored = {
      account: "acct_one",
      items: [
        { id: "10", url: "https://www.tiktok.com/@acct_one/video/10", caption: "First", viewCount: 55, timestamp: 100, removed: false },
        { id: "20", url: "https://www.tiktok.com/@acct_one/video/20", caption: "Second", viewCount: 80, timestamp: 200, removed: false },
      ],
    };

    const stderrPartial = parsePlaylistResult(
      JSON.stringify({ entries: [{ id: "20", title: "Second", view_count: 85, timestamp: 200 }] }),
      "acct_one",
      "ERROR: cursor timeout on page 2",
    );
    expect(stderrPartial.complete).toBe(false);

    const countMismatch = parsePlaylistResult(
      JSON.stringify({
        playlist_count: 2,
        entries: [{ id: "20", title: "Second", view_count: 85, timestamp: 200 }],
      }),
      "acct_one",
    );
    expect(countMismatch.complete).toBe(false);

    const nullEntry = parsePlaylistResult(
      JSON.stringify({
        entries: [{ id: "20", title: "Second", view_count: 85, timestamp: 200 }, null],
      }),
      "acct_one",
    );
    expect(nullEntry.complete).toBe(false);

    const partialFlag = parsePlaylistResult(
      JSON.stringify({
        has_more: true,
        entries: [{ id: "20", title: "Second", view_count: 85, timestamp: 200 }],
      }),
      "acct_one",
    );
    expect(partialFlag.complete).toBe(false);

    expect(() => parsePlaylistResult(JSON.stringify({ status_code: 10000 }), "acct_one")).toThrow();

    const applied = applyPublicList(stored, "acct_one", stderrPartial.items, new Set(["10", "20"]), {
      complete: stderrPartial.complete,
      error: stderrPartial.error,
    });
    expect(applied.ok).toBe(false);
    expect(applied.error).toBeTruthy();
    expect(applied.items.map((x) => ({ id: x.id, removed: x.removed, views: x.viewCount }))).toEqual([
      { id: "20", removed: false, views: 80 },
      { id: "10", removed: false, views: 55 },
    ]);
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

  it("builds safe draft file names from captions", () => {
    expect(draftFileName({ id: "731", caption: "Does your house smell like the litter box?\n#cats" })).toBe(
      "Does your house smell like the litter box [731].mp4",
    );
    expect(draftFileName({ id: "731", caption: "" })).toBe("TikTok video [731].mp4");
    expect(draftFileName({ id: "731", caption: "../a/b: c" })).toBe("ab c [731].mp4");
    expect(draftFileName({ id: "731", caption: "a".repeat(100) })).toBe("a".repeat(60) + " [731].mp4");
    expect(() => draftFileName({ id: "../x", caption: "hi" })).toThrow("Unknown video id.");
  });
});

function makeItem(id: string, overrides: Partial<TiktokVideoItem> = {}): TiktokVideoItem {
  return {
    id,
    caption: `Video ${id}`,
    firstLine: `Video ${id}`,
    viewCount: 10,
    timestamp: Number(id) * 100,
    removed: false,
    saved: true,
    hasCover: true,
    ...overrides,
  };
}

describe("tiktokRefreshController", () => {
  it("keeps website unavailable and starts no refresh when bridge is null", async () => {
    const ctrl = createTiktokRefreshController(() => null);
    await ctrl.open();
    expect(ctrl.getSnapshot()).toMatchObject({
      available: false,
      refreshing: false,
      items: [],
      error: null,
    });
    expect(await ctrl.refresh()).toBeNull();
  });

  it("shows saved videos immediately, refreshes once, and avoids duplicate runs on reopen or manual click", async () => {
    const saved = makeItem("100");
    const added = makeItem("200");
    const listener: { fn: ((p: TiktokVideosProgress) => void) | null } = { fn: null };
    let resolveRefresh!: (res: TiktokVideosRefreshResult) => void;
    let refreshCalls = 0;

    const bridge: TiktokVideosBridge = {
      async info() {
        return { available: true, account: "acct_one" };
      },
      async list(): Promise<TiktokVideosListResult> {
        return {
          available: true,
          account: "acct_one",
          updatedAt: 1000,
          items: [saved, makeItem("99", { removed: true })],
          ytdlpAvailable: true,
          refreshing: false,
          progress: null,
        };
      },
      refresh() {
        refreshCalls++;
        return new Promise<TiktokVideosRefreshResult>((resolve) => {
          resolveRefresh = resolve;
        });
      },
      onProgress(fn) {
        listener.fn = fn;
      },
    };

    const ctrl = createTiktokRefreshController(() => bridge);
    await ctrl.open();

    // Immediately shows only public saved items and disables Refresh while checking
    expect(ctrl.getSnapshot().items.map((x) => x.id)).toEqual(["100"]);
    expect(ctrl.getSnapshot().refreshing).toBe(true);
    expect(ctrl.getSnapshot().progress).toEqual({ stage: "listing" });
    expect(refreshCalls).toBe(1);

    // Emit progress, press Refresh by hand, and simulate close+reopen while still running
    listener.fn?.({ stage: "saving", current: 1, total: 1, id: "200" });
    void ctrl.refresh();
    await ctrl.open();

    expect(refreshCalls).toBe(1);
    expect(ctrl.getSnapshot().refreshing).toBe(true);
    expect(ctrl.getSnapshot().progress).toEqual({ stage: "saving", current: 1, total: 1, id: "200" });

    resolveRefresh({
      ok: true,
      error: null,
      account: "acct_one",
      updatedAt: 2000,
      items: [added, saved],
    });
    await ctrl.whenIdle();

    expect(ctrl.getSnapshot()).toMatchObject({
      available: true,
      account: "acct_one",
      refreshing: false,
      progress: null,
      error: null,
    });
    expect(ctrl.getSnapshot().items.map((x) => x.id)).toEqual(["200", "100"]);
  });

  it("picks up an already-running main-process refresh on list and keeps saved videos when refresh fails", async () => {
    const saved = makeItem("100");
    let resolveRefresh!: (res: TiktokVideosRefreshResult) => void;
    let refreshCalls = 0;

    const bridge: TiktokVideosBridge = {
      async info() {
        return { available: true, account: "acct_one" };
      },
      async list() {
        return {
          available: true,
          account: "acct_one",
          updatedAt: 1000,
          items: [saved],
          ytdlpAvailable: true,
          refreshing: true,
          progress: { stage: "saving", current: 2, total: 4 },
        };
      },
      refresh() {
        refreshCalls++;
        return new Promise<TiktokVideosRefreshResult>((resolve) => {
          resolveRefresh = resolve;
        });
      },
      onProgress() {},
    };

    const ctrl = createTiktokRefreshController(() => bridge);
    await ctrl.open();

    expect(refreshCalls).toBe(1);
    expect(ctrl.getSnapshot().refreshing).toBe(true);
    expect(ctrl.getSnapshot().progress).toEqual({ stage: "saving", current: 2, total: 4 });

    resolveRefresh({
      ok: false,
      error: "Could not read public TikTok videos right now.",
      account: "acct_one",
      updatedAt: 1000,
      items: [],
    });
    await ctrl.whenIdle();

    expect(ctrl.getSnapshot().refreshing).toBe(false);
    expect(ctrl.getSnapshot().error).toBe("Could not read public TikTok videos right now.");
    expect(ctrl.getSnapshot().items.map((x) => x.id)).toEqual(["100"]);
  });
});

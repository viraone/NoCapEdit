import { afterEach, describe, expect, it, vi } from "vitest";
import { cuesForRange, DEFAULT_REEL_SETTINGS, isEmptyReel, loadReelSettings, mediaWindow, MIN_MOMENT_SECONDS, momentFitsVideo, overlapsExisting, padRange, REEL_HANDLE, reelName, saveReelSettings } from "@/lib/edit/reelMaker";
import type { CaptionCue } from "@/lib/models/project";

const cue = (id: string, start: number, end: number, words?: [number, number][]): CaptionCue =>
  ({ id, text: id, start, end, words: words?.map(([s, e]) => ({ text: "w", start: s, end: e })) }) as unknown as CaptionCue;

describe("reel maker helpers", () => {
  it("pads a range with air inside the timeline", () => {
    expect(padRange(10, 40, 300)).toEqual({ start: 9.6, end: 40.4 });
    expect(padRange(0.2, 299.8, 300)).toEqual({ start: 0, end: 300 });
  });

  it("cuts the media with slack on each side, inside the source clip", () => {
    expect(REEL_HANDLE).toBe(10);
    expect(mediaWindow({ start: 90, end: 130 }, { start: 0, end: 300 })).toEqual({ start: 80, end: 140 });
    expect(mediaWindow({ start: 4, end: 30 }, { start: 0, end: 35 })).toEqual({ start: 0, end: 35 });
    expect(mediaWindow({ start: 120, end: 150 }, { start: 100, end: 400 }, 5)).toEqual({ start: 115, end: 155 });
  });

  it("shifts and clips the cues inside the range, with fresh ids", () => {
    const cues = [cue("a", 0, 5), cue("b", 9, 12, [[9, 10], [11, 12]]), cue("c", 20, 31), cue("d", 40, 50)];
    const out = cuesForRange(cues, 10, 30);
    expect(out.map((c) => [c.start, c.end])).toEqual([
      [0, 2],
      [10, 20],
    ]);
    expect(out[0].words?.map((w) => [w.start, w.end])).toEqual([
      [0, 0],
      [1, 2],
    ].filter(([s, e]) => e > s));
    expect(out.every((c) => !["a", "b", "c", "d"].includes(c.id))).toBe(true);
  });

  it("skips a range that mostly repeats an existing reel", () => {
    const existing = [{ start: 100, end: 130 }];
    expect(overlapsExisting(105, 135, existing)).toBe(true);
    expect(overlapsExisting(120, 150, existing)).toBe(false);
    expect(overlapsExisting(200, 230, existing)).toBe(false);
  });

  it("keeps a moment only when enough of it lies inside the video", () => {
    expect(MIN_MOMENT_SECONDS).toBe(1);
    expect(momentFitsVideo(1.6, 38.4, 40.07)).toBe(true);
    expect(momentFitsVideo(41.6, 45, 40.07)).toBe(false);
    expect(momentFitsVideo(39.5, 45, 40.07)).toBe(false);
    expect(momentFitsVideo(30, 45, 40.07)).toBe(true);
    expect(momentFitsVideo(10, 10, 40)).toBe(false);
    expect(momentFitsVideo(20, 10, 40)).toBe(false);
    expect(momentFitsVideo(-5, 0.5, 40)).toBe(false);
    expect(momentFitsVideo(NaN, 10, 40)).toBe(false);
    expect(momentFitsVideo(0, 10, 0)).toBe(false);
  });

  it("spots a reel whose cut never finished", () => {
    const info = { index: 1, title: "t", score: 9, start: 10, end: 40 };
    expect(isEmptyReel({ reel: info, clips: [] })).toBe(true);
    expect(isEmptyReel({ reel: info, clips: [{} as never] })).toBe(false);
    expect(isEmptyReel({ reel: undefined, clips: [] })).toBe(false);
  });

  it("names reels after the source, index and title", () => {
    expect(reelName("Suitman show", 3, "  The heckler   bit ")).toBe("Suitman show · Reel 3 · The heckler bit");
    expect(reelName("Show", 1, "")).toBe("Show · Reel 1 · Untitled");
  });

  describe("saved settings", () => {
    const store = new Map<string, string>();
    afterEach(() => {
      store.clear();
      vi.unstubAllGlobals();
    });
    const stub = () => vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });

    it("defaults to 20 reels of about 30 s", () => {
      stub();
      expect(DEFAULT_REEL_SETTINGS).toEqual({ count: 20, targetSeconds: 30 });
      expect(loadReelSettings()).toEqual(DEFAULT_REEL_SETTINGS);
    });

    it("keeps a count the user chose, and resets one saved before 20 became the default", () => {
      stub();
      saveReelSettings({ count: 5, targetSeconds: 60 });
      expect(loadReelSettings()).toEqual({ count: 5, targetSeconds: 60 });
      store.set("reelflow.reels", JSON.stringify({ count: 15, targetSeconds: 15, v: 3 }));
      expect(loadReelSettings()).toEqual({ count: 20, targetSeconds: 15 });
      store.set("reelflow.reels", JSON.stringify({ count: 15, targetSeconds: 60, v: 4 }));
      expect(loadReelSettings()).toEqual({ count: 15, targetSeconds: 60 });
      store.set("reelflow.reels", JSON.stringify({ count: 20, targetSeconds: 30, v: 4 }));
      expect(loadReelSettings()).toEqual({ count: 20, targetSeconds: 30 });
      store.set("reelflow.reels", JSON.stringify({ count: 7, targetSeconds: 99, v: 4 }));
      expect(loadReelSettings()).toEqual(DEFAULT_REEL_SETTINGS);
    });
  });
});

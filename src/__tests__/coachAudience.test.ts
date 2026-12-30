import { afterEach, describe, expect, it, vi } from "vitest";
import {
  chooseCoach,
  coachChoices,
  isTikTok,
  rememberTikTok,
  TIKTOK_FACTS_LINE,
  tiktokSources,
} from "@/lib/coach/audience";

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void };

function fakeStore(initial: Record<string, string> = {}): Store & { data: Map<string, string> } {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem(k: string) {
      return data.has(k) ? data.get(k)! : null;
    },
    setItem(k: string, v: string) {
      data.set(k, v);
    },
  };
}

describe("audience", () => {
  it("exports the facts line", () => {
    expect(TIKTOK_FACTS_LINE).toBe("AUDIENCE: TikTok");
  });

  it("tiktokSources returns [] when missing", () => {
    const store = fakeStore();
    expect(tiktokSources(store)).toEqual([]);
  });

  it("tiktokSources returns [] when unreadable", () => {
    const store = fakeStore({ "reelflow.tiktokSources": "not json" });
    expect(tiktokSources(store)).toEqual([]);
  });

  it("tiktokSources returns [] when not an array", () => {
    const store = fakeStore({ "reelflow.tiktokSources": JSON.stringify({ a: 1 }) });
    expect(tiktokSources(store)).toEqual([]);
  });

  it("tiktokSources returns [] when array of non-strings", () => {
    const store = fakeStore({ "reelflow.tiktokSources": JSON.stringify([1, 2]) });
    expect(tiktokSources(store)).toEqual([]);
  });

  it("tiktokSources returns saved ids", () => {
    const store = fakeStore({ "reelflow.tiktokSources": JSON.stringify(["a", "b"]) });
    expect(tiktokSources(store)).toEqual(["a", "b"]);
  });

  it("rememberTikTok adds once", () => {
    const store = fakeStore();
    rememberTikTok("x", true, store);
    rememberTikTok("x", true, store);
    expect(tiktokSources(store)).toEqual(["x"]);
  });

  it("rememberTikTok removes", () => {
    const store = fakeStore({ "reelflow.tiktokSources": JSON.stringify(["x", "y"]) });
    rememberTikTok("x", false, store);
    expect(tiktokSources(store)).toEqual(["y"]);
  });

  it("rememberTikTok never throws on bad store", () => {
    const store: Store = {
      getItem() {
        throw new Error("boom");
      },
      setItem() {
        throw new Error("boom");
      },
    };
    expect(() => rememberTikTok("x", true, store)).not.toThrow();
  });

  it("isTikTok false for null/undefined", () => {
    expect(isTikTok(null)).toBe(false);
    expect(isTikTok(undefined)).toBe(false);
  });

  it("isTikTok uses reel.platform when reel is set", () => {
    expect(isTikTok({ id: "a", reel: { platform: "tiktok" } })).toBe(true);
    expect(isTikTok({ id: "a", reel: {} })).toBe(false);
    expect(isTikTok({ id: "a", reel: null })).toBe(false);
  });

  it("isTikTok ignores formatId and sources when reel is set", () => {
    const store = fakeStore({ "reelflow.tiktokSources": JSON.stringify(["a"]) });
    // Instagram clip (reel with no platform) is false even if formatId is tiktok or id remembered
    expect(isTikTok({ id: "a", formatId: "tiktok", reel: {} }, store)).toBe(false);
  });

  it("isTikTok true when formatId is tiktok", () => {
    expect(isTikTok({ id: "a", formatId: "tiktok" })).toBe(true);
  });

  it("isTikTok true when id is in sources", () => {
    const store = fakeStore({ "reelflow.tiktokSources": JSON.stringify(["a"]) });
    expect(isTikTok({ id: "a" }, store)).toBe(true);
  });

  it("isTikTok false otherwise", () => {
    const store = fakeStore();
    expect(isTikTok({ id: "a", formatId: "instagram" }, store)).toBe(false);
  });
});

describe("coach choice", () => {
  it("coachChoices on an empty store returns {}", () => {
    const store = fakeStore();
    expect(coachChoices(store)).toEqual({});
  });

  it("chooseCoach stores and replaces choices", () => {
    const store = fakeStore();
    chooseCoach("a", "tiktok", store);
    expect(coachChoices(store)).toEqual({ a: "tiktok" });
    chooseCoach("b", "instagram", store);
    expect(coachChoices(store)).toEqual({ a: "tiktok", b: "instagram" });
    chooseCoach("a", "instagram", store);
    expect(coachChoices(store)).toEqual({ a: "instagram", b: "instagram" });
  });

  it("coachChoices ignores bad data", () => {
    expect(coachChoices(fakeStore({ "reelflow.coachChoice": "not json" }))).toEqual({});
    expect(coachChoices(fakeStore({ "reelflow.coachChoice": "[1,2]" }))).toEqual({});
    expect(
      coachChoices(
        fakeStore({ "reelflow.coachChoice": '{"a":"tiktok","b":"facebook","c":5}' }),
      ),
    ).toEqual({ a: "tiktok" });
  });

  it("coachChoices(null) gives {} and chooseCoach with null does not throw", () => {
    expect(coachChoices(null)).toEqual({});
    expect(() => chooseCoach("a", "tiktok", null)).not.toThrow();
  });

  it("isTikTok: saved tiktok choice wins for plain project", () => {
    const store = fakeStore();
    chooseCoach("p1", "tiktok", store);
    expect(isTikTok({ id: "p1" }, store)).toBe(true);
  });

  it("isTikTok: saved instagram choice overrides formatId", () => {
    const store = fakeStore();
    chooseCoach("p2", "instagram", store);
    expect(isTikTok({ id: "p2", formatId: "tiktok" }, store)).toBe(false);
  });

  it("isTikTok: saved choice overrides reel.platform", () => {
    const store = fakeStore();
    chooseCoach("p3", "instagram", store);
    expect(isTikTok({ id: "p3", reel: { platform: "tiktok" } }, store)).toBe(false);
    chooseCoach("p4", "tiktok", store);
    expect(isTikTok({ id: "p4", reel: {} }, store)).toBe(true);
  });

  it("isTikTok: saved choice overrides tiktokSources", () => {
    const store = fakeStore();
    rememberTikTok("p5", true, store);
    chooseCoach("p5", "instagram", store);
    expect(isTikTok({ id: "p5" }, store)).toBe(false);
  });

  it("isTikTok: old rules hold with no choice saved", () => {
    const store = fakeStore();
    expect(isTikTok({ id: "p6", formatId: "tiktok" }, store)).toBe(true);
    expect(isTikTok({ id: "p7" }, store)).toBe(false);
  });

  it("isTikTok: constructor id with nothing saved is false", () => {
    const store = fakeStore();
    expect(isTikTok({ id: "constructor" }, store)).toBe(false);
  });
});

describe("isTikTok window guard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("isTikTok false on the website", () => {
    vi.stubGlobal("window", {});
    expect(isTikTok({ id: "a", formatId: "tiktok" }, null)).toBe(false);
    expect(isTikTok({ id: "a", reel: { platform: "tiktok" } }, null)).toBe(false);
  });

  it("isTikTok true in the desktop app", () => {
    vi.stubGlobal("window", { nocapDesktop: {} });
    expect(isTikTok({ id: "a", formatId: "tiktok" }, null)).toBe(true);
  });
});

import { describe, it, expect, vi } from "vitest";
import {
  EMPTY_VOICE,
  loadVoice,
  saveVoice,
  creditLine,
  withCredit,
  voiceKey,
  type Voice,
} from "@/lib/coach/postVoice";

function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    _map: map,
  };
}

describe("creditLine", () => {
  it("returns empty for non-review speaker", () => {
    expect(creditLine({ speaker: "me", name: "X", got: "money", brand: "" })).toBe("");
    expect(creditLine({ speaker: null, name: "X", got: "money", brand: "" })).toBe("");
  });

  it("formats name only", () => {
    expect(creditLine({ speaker: "review", name: "All About Cats", got: "nothing", brand: "" })).toBe(
      "Review: All About Cats",
    );
  });

  it("strips leading @ and joins with got", () => {
    expect(creditLine({ speaker: "review", name: "@allaboutcats", got: "money", brand: "" })).toBe(
      "Review: allaboutcats · Paid review",
    );
  });

  it("gifted product only when name empty", () => {
    expect(creditLine({ speaker: "review", name: "", got: "product", brand: "" })).toBe("Gifted product");
  });

  it("empty when name empty and got nothing", () => {
    expect(creditLine({ speaker: "review", name: "", got: "nothing", brand: "" })).toBe("");
  });
});

describe("withCredit", () => {
  it("returns caption unchanged when credit line empty", () => {
    expect(withCredit("Hello", { speaker: "me", name: "X", got: "money", brand: "" })).toBe("Hello");
  });

  it("returns caption unchanged when caption is blank", () => {
    expect(withCredit("   ", { speaker: "review", name: "X", got: "money", brand: "" })).toBe("   ");
  });

  it("appends credit line", () => {
    const voice: Voice = { speaker: "review", name: "X", got: "money", brand: "" };
    expect(withCredit("Hello  ", voice)).toBe("Hello\nReview: X · Paid review");
  });

  it("does not duplicate when already present (case-insensitive)", () => {
    const voice: Voice = { speaker: "review", name: "X", got: "money", brand: "" };
    expect(withCredit("Hello\nreview: x · paid review", voice)).toBe("Hello\nreview: x · paid review");
  });
});

describe("voiceKey", () => {
  it("changes when speaker changes", () => {
    const base: Voice = { speaker: "me", name: "n", got: "nothing", brand: "b" };
    expect(voiceKey(base)).not.toBe(voiceKey({ ...base, speaker: "review" }));
  });

  it("changes when brand changes", () => {
    const base: Voice = { speaker: "me", name: "n", got: "nothing", brand: "b" };
    expect(voiceKey(base)).not.toBe(voiceKey({ ...base, brand: "c" }));
  });

  it("does not change when name or got changes", () => {
    const base: Voice = { speaker: "me", name: "n", got: "nothing", brand: "b" };
    expect(voiceKey(base)).toBe(voiceKey({ ...base, name: "other" }));
    expect(voiceKey(base)).toBe(voiceKey({ ...base, got: "money" }));
  });
});

describe("loadVoice / saveVoice", () => {
  it("returns EMPTY_VOICE parts when storage missing", () => {
    expect(loadVoice("p1")).toEqual(EMPTY_VOICE);
  });

  it("returns EMPTY_VOICE parts when keys missing", () => {
    const store = fakeStorage();
    expect(loadVoice("p1", store)).toEqual(EMPTY_VOICE);
  });

  it("handles broken JSON gracefully", () => {
    const store = fakeStorage({ "nocap.postVoice": "{not json", "nocap.postBrand": "BrandX" });
    const v = loadVoice("p1", store);
    expect(v).toEqual({ ...EMPTY_VOICE, brand: "BrandX" });
  });

  it("handles wrong values gracefully", () => {
    const store = fakeStorage({
      "nocap.postVoice": JSON.stringify({ p1: { speaker: "weird", name: 123, got: "bad" } }),
      "nocap.postBrand": "B",
    });
    expect(loadVoice("p1", store)).toEqual({ speaker: null, name: "", got: "nothing", brand: "B" });
  });

  it("save then load for two projects sharing one brand", () => {
    const store = fakeStorage();
    const v1: Voice = { speaker: "review", name: "A", got: "product", brand: "Shared" };
    const v2: Voice = { speaker: "me", name: "B", got: "money", brand: "Shared" };
    saveVoice("p1", v1, store);
    saveVoice("p2", v2, store);
    expect(loadVoice("p1", store)).toEqual(v1);
    expect(loadVoice("p2", store)).toEqual(v2);
    expect(store._map.get("nocap.postBrand")).toBe("Shared");
  });

  it("never throws when setItem throws", () => {
    const store = {
      getItem: vi.fn(() => null),
      setItem: vi.fn(() => {
        throw new Error("boom");
      }),
    };
    expect(() => saveVoice("p1", EMPTY_VOICE, store)).not.toThrow();
  });
});

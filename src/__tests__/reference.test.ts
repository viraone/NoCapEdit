import { describe, it, expect, vi } from "vitest";
import {
  partsKey,
  syncReference,
  setOk,
  setHeard,
  sameWords,
  sectionParts,
  approvedSamples,
  type Part,
  type Section,
} from "@/lib/coach/reference";

describe("partsKey", () => {
  it("joins parts with formatted numbers", () => {
    const parts: Part[] = [
      { assetId: "a", inPoint: 1.234, outPoint: 2.345, speed: 1 },
      { assetId: "b", inPoint: 0, outPoint: 10, speed: 1.5 },
    ];
    expect(partsKey(parts)).toBe("a:1.23:2.35:1.00|b:0.00:10.00:1.50");
  });

  it("returns empty string for empty parts", () => {
    expect(partsKey([])).toBe("");
  });
});

describe("syncReference", () => {
  it("skips entries with no parts", () => {
    const old: Section[] = [];
    const now = [{ label: "L", written: "W", parts: [] as Part[] }];
    expect(syncReference(old, now)).toEqual([]);
  });

  it("keeps heard and ok for matching key", () => {
    const parts: Part[] = [{ assetId: "a", inPoint: 0, outPoint: 1, speed: 1 }];
    const key = partsKey(parts);
    const old: Section[] = [
      { key, label: "old", written: "old", heard: "hi", ok: true, parts },
    ];
    const now = [{ label: "new", written: "new", parts }];
    const result = syncReference(old, now);
    expect(result).toHaveLength(1);
    expect(result[0].heard).toBe("hi");
    expect(result[0].ok).toBe(true);
    expect(result[0].label).toBe("new");
  });

  it("sets heard null and ok false for new key", () => {
    const parts: Part[] = [{ assetId: "a", inPoint: 0, outPoint: 1, speed: 1 }];
    const result = syncReference([], [{ label: "L", written: "W", parts }]);
    expect(result[0].heard).toBeNull();
    expect(result[0].ok).toBe(false);
  });

  it("appends old ok sections not in now", () => {
    const p1: Part[] = [{ assetId: "a", inPoint: 0, outPoint: 1, speed: 1 }];
    const p2: Part[] = [{ assetId: "b", inPoint: 0, outPoint: 1, speed: 1 }];
    const k1 = partsKey(p1);
    const k2 = partsKey(p2);
    const old: Section[] = [
      { key: k1, label: "1", written: "1", heard: null, ok: true, parts: p1 },
      { key: k2, label: "2", written: "2", heard: null, ok: true, parts: p2 },
    ];
    const now = [{ label: "1", written: "1", parts: p1 }];
    const result = syncReference(old, now);
    expect(result).toHaveLength(2);
    expect(result[0].key).toBe(k1);
    expect(result[1].key).toBe(k2);
  });

  it("does not append old sections with ok false", () => {
    const p1: Part[] = [{ assetId: "a", inPoint: 0, outPoint: 1, speed: 1 }];
    const p2: Part[] = [{ assetId: "b", inPoint: 0, outPoint: 1, speed: 1 }];
    const k2 = partsKey(p2);
    const old: Section[] = [
      { key: k2, label: "2", written: "2", heard: null, ok: false, parts: p2 },
    ];
    const now = [{ label: "1", written: "1", parts: p1 }];
    const result = syncReference(old, now);
    expect(result).toHaveLength(1);
  });

  it("caps at 40 sections", () => {
    const old: Section[] = [];
    const now = Array.from({ length: 45 }, (_, i) => ({
      label: `L${i}`,
      written: `W${i}`,
      parts: [{ assetId: `a${i}`, inPoint: 0, outPoint: 1, speed: 1 }] as Part[],
    }));
    const result = syncReference(old, now);
    expect(result.length).toBeLessThanOrEqual(40);
  });
});

describe("setOk", () => {
  it("returns a new array with updated ok", () => {
    const s: Section = { key: "k", label: "L", written: "W", heard: null, ok: false, parts: [] };
    const arr = [s];
    const next = setOk(arr, "k", true);
    expect(next).not.toBe(arr);
    expect(next[0].ok).toBe(true);
    expect(arr[0].ok).toBe(false);
  });
});

describe("setHeard", () => {
  it("returns a new array with updated heard", () => {
    const s: Section = { key: "k", label: "L", written: "W", heard: null, ok: false, parts: [] };
    const arr = [s];
    const next = setHeard(arr, "k", "hello");
    expect(next).not.toBe(arr);
    expect(next[0].heard).toBe("hello");
    expect(arr[0].heard).toBeNull();
  });
});

describe("sameWords", () => {
  it("ignores case, punctuation and spacing", () => {
    expect(sameWords("Hello, World!", "hello world")).toBe(true);
    expect(sameWords("A-B C", "abc")).toBe(true);
  });

  it("returns false for different words", () => {
    expect(sameWords("hello", "world")).toBe(false);
  });
});

describe("sectionParts", () => {
  it("returns [] for an empty span", () => {
    const project = { clips: [], overlays: [] } as unknown as Parameters<typeof sectionParts>[0];
    expect(sectionParts(project, { start: 0, end: 0 })).toEqual([]);
    expect(sectionParts(project, { start: 1, end: 1 })).toEqual([]);
    expect(sectionParts(project, { start: 2, end: 1 })).toEqual([]);
  });
});

describe("approvedSamples", () => {
  const STORAGE_KEY = "nocap.coachReference";

  const mockStorage = (data: Record<string, Section[]> | string | null) => {
    const store: Record<string, string> = {};
    if (typeof data === "string") {
      store[STORAGE_KEY] = data;
    } else if (data !== null) {
      store[STORAGE_KEY] = JSON.stringify(data);
    }
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, value: string) => {
        store[key] = value;
      },
    });
  };

  it("only returns ok sections", () => {
    const p1: Part[] = [{ assetId: "a", inPoint: 0, outPoint: 1, speed: 1 }];
    const p2: Part[] = [{ assetId: "b", inPoint: 0, outPoint: 1, speed: 1 }];
    const store: Record<string, Section[]> = {
      p1: [
        { key: "k1", label: "L1", written: "W1", heard: null, ok: true, parts: p1 },
        { key: "k2", label: "L2", written: "W2", heard: null, ok: false, parts: p2 },
      ],
    };
    mockStorage(store);
    const samples = approvedSamples();
    expect(samples).toHaveLength(1);
    expect(samples[0].label).toBe("L1");
  });

  it("heard wins over written", () => {
    const p1: Part[] = [{ assetId: "a", inPoint: 0, outPoint: 1, speed: 1 }];
    const store: Record<string, Section[]> = {
      p1: [
        { key: "k1", label: "L1", written: "Written", heard: "Heard", ok: true, parts: p1 },
      ],
    };
    mockStorage(store);
    const samples = approvedSamples();
    expect(samples[0].words).toBe("Heard");
  });

  it("seconds is right for two parts and speed 2", () => {
    const parts: Part[] = [
      { assetId: "a", inPoint: 0, outPoint: 10, speed: 2 },
      { assetId: "b", inPoint: 0, outPoint: 10, speed: 2 },
    ];
    const store: Record<string, Section[]> = {
      p1: [
        { key: "k1", label: "L1", written: "W1", heard: null, ok: true, parts },
      ],
    };
    mockStorage(store);
    const samples = approvedSamples();
    expect(samples[0].seconds).toBe(10.0);
  });

  it("duplicates appear once", () => {
    const p1: Part[] = [{ assetId: "a", inPoint: 0, outPoint: 1, speed: 1 }];
    const p2: Part[] = [{ assetId: "b", inPoint: 0, outPoint: 1, speed: 1 }];
    const store: Record<string, Section[]> = {
      p1: [
        { key: "k1", label: "L1", written: "Same", heard: null, ok: true, parts: p1 },
        { key: "k2", label: "L2", written: "Same", heard: null, ok: true, parts: p2 },
      ],
    };
    mockStorage(store);
    const samples = approvedSamples();
    expect(samples).toHaveLength(1);
  });

  it("max is respected", () => {
    const store: Record<string, Section[]> = {
      p1: Array.from({ length: 10 }, (_, i) => ({
        key: `k${i}`,
        label: `L${i}`,
        written: `W${i}`,
        heard: null,
        ok: true,
        parts: [{ assetId: `a${i}`, inPoint: 0, outPoint: 1, speed: 1 }] as Part[],
      })),
    };
    mockStorage(store);
    const samples = approvedSamples(5);
    expect(samples).toHaveLength(5);
  });

  it("bad JSON gives []", () => {
    mockStorage("{ invalid json");
    const samples = approvedSamples();
    expect(samples).toEqual([]);
  });
});

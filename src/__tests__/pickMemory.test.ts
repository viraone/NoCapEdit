import { describe, it, expect, vi } from "vitest";
import { savePick, loadPick, forgetPick, type SavedPick } from "@/lib/coach/pickMemory";

const STORAGE_KEY = "nocap.coachPick";

function makeStorage() {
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

function makePick(snapshot: string, piecesCount = 1): SavedPick {
  const pieces = Array.from({ length: piecesCount }, (_, i) => ({
    start: i,
    end: i + 1,
    text: "x",
  }));
  return {
    snapshot,
    answer: { pieces } as unknown as SavedPick["answer"],
    spans: pieces.map((p) => ({ start: p.start, end: p.end })),
    lines: [{ start: 0, end: 1, text: "x" }],
    videoSeconds: 10,
  };
}

describe("pickMemory", () => {
  it("savePick then loadPick with same snapshot returns it", () => {
    vi.stubGlobal("localStorage", makeStorage());
    const pick = makePick("snap1");
    savePick("p1", pick);
    expect(loadPick("p1", "snap1")).toEqual(pick);
    vi.unstubAllGlobals();
  });

  it("another snapshot gives null and the entry is kept", () => {
    vi.stubGlobal("localStorage", makeStorage());
    const pick = makePick("snap1");
    savePick("p1", pick);
    expect(loadPick("p1", "other")).toBeNull();
    expect(loadPick("p1", "snap1")).toEqual(pick);
    vi.unstubAllGlobals();
  });

  it("spans of the wrong length gives null", () => {
    vi.stubGlobal("localStorage", makeStorage());
    const pick = makePick("snap1", 2);
    pick.spans = [{ start: 0, end: 1 }];
    savePick("p1", pick);
    expect(loadPick("p1", "snap1")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("forgetPick removes it", () => {
    vi.stubGlobal("localStorage", makeStorage());
    const pick = makePick("snap1");
    savePick("p1", pick);
    forgetPick("p1");
    expect(loadPick("p1", "snap1")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("rubbish in storage gives null", () => {
    const storage = makeStorage();
    vi.stubGlobal("localStorage", storage);
    storage.setItem(STORAGE_KEY, "not json");
    expect(loadPick("p1", "snap1")).toBeNull();
    vi.unstubAllGlobals();
  });
});

import { describe, expect, it } from "vitest";
import { hookIndex, playOrder, viewPieces, splitHook, opensOnLaterFootage } from "@/lib/coach/hookView";
import type { Piece } from "@/lib/coach/hookView";

const pieces: Piece[] = [
  { start: 25, end: 34, label: "Why" },
  { start: 42, end: 50, label: "Proof" },
  { start: 64, end: 70, label: "Hook" },
  { start: 91, end: 95, label: "Ending" },
];

describe("hookIndex", () => {
  it("finds the hook at index 2", () => {
    expect(hookIndex(pieces)).toBe(2);
  });

  it("returns -1 when no Hook label", () => {
    const noHook: Piece[] = [
      { start: 25, end: 34, label: "Why" },
      { start: 42, end: 50, label: "Proof" },
      { start: 64, end: 70, label: "Ending" },
    ];
    expect(hookIndex(noHook)).toBe(-1);
  });

  it("returns -1 when Hook is on the first piece", () => {
    const firstHook: Piece[] = [
      { start: 0, end: 5, label: "Hook" },
      { start: 9, end: 12 },
    ];
    expect(hookIndex(firstHook)).toBe(-1);
  });

  it("matches trimmed case-insensitive label", () => {
    const spaced: Piece[] = [
      { start: 0, end: 5, label: "Why" },
      { start: 9, end: 12, label: " hook " },
    ];
    expect(hookIndex(spaced)).toBe(1);
  });
});

describe("playOrder", () => {
  it("puts hook first when hookFirst is true", () => {
    expect(playOrder(pieces, true)).toEqual([2, 0, 1, 3]);
  });

  it("keeps time order when hookFirst is false", () => {
    expect(playOrder(pieces, false)).toEqual([0, 1, 2, 3]);
  });

  it("keeps time order when hookFirst is true but no hook exists", () => {
    const noHook: Piece[] = [
      { start: 25, end: 34, label: "Why" },
      { start: 42, end: 50, label: "Proof" },
      { start: 64, end: 70, label: "Ending" },
    ];
    expect(playOrder(noHook, true)).toEqual([0, 1, 2]);
  });
});

describe("viewPieces", () => {
  it("reorders hook first with labels unchanged", () => {
    const result = viewPieces(pieces, true);
    expect(result.map((p) => p.label)).toEqual(["Hook", "Why", "Proof", "Ending"]);
    expect(result.map((p) => p.start)).toEqual([64, 25, 42, 91]);
  });

  it("returns copies and leaves originals unchanged", () => {
    const result = viewPieces(pieces, true);
    expect(result[0]).not.toBe(pieces[2]);
    expect(pieces[2].label).toBe("Hook");
  });

  it("removes hook label and sets first to Opening when not hookFirst", () => {
    const result = viewPieces(pieces, false);
    expect(result.map((p) => p.start)).toEqual([25, 42, 64, 91]);
    expect(result.map((p) => p.label)).toEqual(["Opening", "Proof", undefined, "Ending"]);
    expect("label" in result[2]).toBe(false);
    expect(pieces[2].label).toBe("Hook");
    expect(pieces[0].label).toBe("Why");
  });

  it("keeps labels unchanged when no hook and hookFirst false", () => {
    const noHook: Piece[] = [
      { start: 1, end: 2, label: "Why" },
      { start: 3, end: 4 },
    ];
    const result = viewPieces(noHook, false);
    expect(result[0].label).toBe("Why");
    expect(result.map((p) => p.label)).toEqual(["Why", undefined]);
  });
});

describe("splitHook", () => {
  it("removes parts wholly inside the hook", () => {
    const parts = [{ start: 25, end: 35 }, { start: 64, end: 70 }, { start: 91, end: 95 }];
    const hook = { start: 64, end: 70 };
    expect(splitHook(parts, hook)).toEqual([{ start: 25, end: 35 }, { start: 91, end: 95 }]);
  });

  it("keeps the tail when part starts at hook start", () => {
    const parts = [{ start: 64, end: 75 }];
    const hook = { start: 64, end: 70 };
    expect(splitHook(parts, hook)).toEqual([{ start: 70, end: 75 }]);
  });

  it("splits a part that contains the hook", () => {
    const parts = [{ start: 60, end: 75 }];
    const hook = { start: 64, end: 70 };
    expect(splitHook(parts, hook)).toEqual([{ start: 60, end: 64 }, { start: 70, end: 75 }]);
  });

  it("keeps only the head when part ends inside the hook", () => {
    const parts = [{ start: 60, end: 66 }];
    const hook = { start: 64, end: 70 };
    expect(splitHook(parts, hook)).toEqual([{ start: 60, end: 64 }]);
  });

  it("drops leftovers shorter than 0.05", () => {
    const parts = [{ start: 64, end: 70.02 }];
    const hook = { start: 64, end: 70 };
    expect(splitHook(parts, hook)).toEqual([]);
  });

  it("returns equal copies for non-overlapping parts", () => {
    const parts = [{ start: 25, end: 35 }];
    const hook = { start: 64, end: 70 };
    const result = splitHook(parts, hook);
    expect(result).toEqual([{ start: 25, end: 35 }]);
    expect(result[0]).not.toBe(parts[0]);
  });
});

describe("opensOnLaterFootage", () => {
  it("returns false for an empty array", () => {
    expect(opensOnLaterFootage([])).toBe(false);
  });

  it("returns false for one clip", () => {
    expect(opensOnLaterFootage([{ inPoint: 10 }])).toBe(false);
  });

  it("returns false for clips in time order", () => {
    expect(opensOnLaterFootage([{ inPoint: 25.98 }, { inPoint: 42.89 }, { inPoint: 91.23 }])).toBe(false);
  });

  it("returns true when hook first", () => {
    expect(opensOnLaterFootage([{ inPoint: 64.92 }, { inPoint: 25.98 }, { inPoint: 42.89 }])).toBe(true);
  });

  it("returns false when out of order by half a second", () => {
    expect(opensOnLaterFootage([{ inPoint: 10.5 }, { inPoint: 10 }])).toBe(false);
  });

  it("returns true when out of order by more than 1 second", () => {
    expect(opensOnLaterFootage([{ inPoint: 12 }, { inPoint: 10 }])).toBe(true);
  });
});

import { describe, it, expect } from "vitest";
import { createClip, createProject, normalizeProject, type UpperClip } from "@/lib/models/project";
import {
  sortedUppers,
  upperEnd,
  uppersEnd,
  upperPieceAt,
  splitUpperAt,
  removeUpperPiece,
  clampUpperStart,
  moveUpperPiece,
  closeGapBefore,
  addUpperPiece,
} from "@/lib/models/upper";

const clip = (id: string, duration: number, extra = {}) => ({
  ...createClip({ assetId: "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  ...extra,
});

const piece = (id: string, start: number, duration: number, extra = {}): UpperClip => ({
  clip: clip(id, duration, extra),
  start,
});

describe("sortedUppers", () => {
  it("sorts by start", () => {
    const a = piece("A", 5, 2);
    const b = piece("B", 1, 2);
    const c = piece("C", 3, 2);
    const sorted = sortedUppers([a, b, c]);
    expect(sorted.map((u) => u.clip.id)).toEqual(["B", "C", "A"]);
  });

  it("returns empty array for null/undefined", () => {
    expect(sortedUppers(null)).toEqual([]);
    expect(sortedUppers(undefined)).toEqual([]);
  });
});

describe("uppersEnd", () => {
  it("is the largest end of two pieces", () => {
    const a = piece("A", 0, 5);
    const b = piece("B", 3, 4);
    expect(uppersEnd([a, b])).toBe(7);
  });

  it("is 0 when none", () => {
    expect(uppersEnd([])).toBe(0);
    expect(uppersEnd(null)).toBe(0);
  });
});

describe("upperPieceAt", () => {
  it("finds the piece inside", () => {
    const a = piece("A", 0, 5);
    const b = piece("B", 6, 4);
    expect(upperPieceAt([a, b], 2)?.clip.id).toBe("A");
    expect(upperPieceAt([a, b], 7)?.clip.id).toBe("B");
  });

  it("returns null in a gap", () => {
    const a = piece("A", 0, 5);
    const b = piece("B", 6, 4);
    expect(upperPieceAt([a, b], 5.5)).toBeNull();
  });

  it("returns null at the exact end", () => {
    const a = piece("A", 0, 5);
    expect(upperPieceAt([a], 5)).toBeNull();
  });

  it("picks the later start when overlapping", () => {
    const a = piece("A", 0, 10);
    const b = piece("B", 3, 4);
    expect(upperPieceAt([a, b], 4)?.clip.id).toBe("B");
  });
});

describe("splitUpperAt", () => {
  it("splits a 10s piece at start 2, t = 6 into two", () => {
    const p = piece("A", 2, 10);
    const result = splitUpperAt([p], 6);
    expect(result).not.toBeNull();
    expect(result!.length).toBe(2);
    const first = result!.find((u) => u.clip.id === "A")!;
    const second = result!.find((u) => u.clip.id !== "A")!;
    expect(first.clip.outPoint).toBe(first.clip.inPoint + 4);
    expect(second.start).toBe(6);
    expect(second.clip.inPoint).toBe(second.clip.inPoint);
    expect(second.clip.inPoint).toBe(first.clip.outPoint);
    expect(second.clip.outPoint).toBe(p.clip.outPoint);
    expect(second.clip.id).not.toBe(first.clip.id);
    expect(second.clip.assetId).toBe(first.clip.assetId);
    expect(upperEnd(first) - first.start + (upperEnd(second) - second.start)).toBeCloseTo(10);
  });

  it("splits with speed 2 (source time advances twice as fast)", () => {
    const p = piece("A", 0, 10, { speed: 2 });
    const result = splitUpperAt([p], 3);
    expect(result).not.toBeNull();
    const first = result!.find((u) => u.clip.id === "A")!;
    const second = result!.find((u) => u.clip.id !== "A")!;
    expect(first.clip.outPoint).toBeCloseTo(6);
    expect(second.clip.inPoint).toBeCloseTo(6);
  });

  it("returns null within 0.1s of an end", () => {
    const p = piece("A", 0, 10);
    expect(splitUpperAt([p], 9.95)).toBeNull();
    expect(splitUpperAt([p], 0.05)).toBeNull();
  });

  it("returns null outside any piece", () => {
    const p = piece("A", 0, 5);
    expect(splitUpperAt([p], 7)).toBeNull();
  });

  it("does not mutate the input array", () => {
    const p = piece("A", 2, 10);
    const input = [p];
    splitUpperAt(input, 6);
    expect(input.length).toBe(1);
    expect(input[0]).toBe(p);
    expect(p.clip.outPoint).toBe(10);
  });
});

describe("removeUpperPiece", () => {
  it("removes only the id given", () => {
    const a = piece("A", 0, 5);
    const b = piece("B", 6, 4);
    const result = removeUpperPiece([a, b], "A");
    expect(result.length).toBe(1);
    expect(result[0].clip.id).toBe("B");
  });
});

describe("clampUpperStart", () => {
  it("free move to 3 with one piece", () => {
    const a = piece("A", 0, 5);
    expect(clampUpperStart([a], "A", 3)).toBe(3);
  });

  it("cannot go below 0", () => {
    const a = piece("A", 0, 5);
    expect(clampUpperStart([a], "A", -2)).toBe(0);
  });

  it("two pieces [0..4] and [6..9]: moving second to 2 stops at 4", () => {
    const a = piece("A", 0, 4);
    const b = piece("B", 6, 3);
    expect(clampUpperStart([a, b], "B", 2)).toBe(4);
  });

  it("two pieces [0..4] and [6..9]: moving first to 5 stops at 2", () => {
    const a = piece("A", 0, 4);
    const b = piece("B", 6, 3);
    expect(clampUpperStart([a, b], "A", 5)).toBe(2);
  });

  it("snaps to a neighbour's edge within 0.15 (wanted 4.1 gives 4)", () => {
    const a = piece("A", 0, 4);
    const b = piece("B", 6, 3);
    expect(clampUpperStart([a, b], "B", 4.1)).toBe(4);
  });

  it("a piece that fits exactly between neighbours cannot move", () => {
    const a = piece("A", 0, 4);
    const b = piece("B", 4, 2);
    const c = piece("C", 6, 3);
    expect(clampUpperStart([a, b, c], "B", 1)).toBe(4);
    expect(clampUpperStart([a, b, c], "B", 5)).toBe(4);
  });

  it("unknown id returns wanted", () => {
    const a = piece("A", 0, 5);
    expect(clampUpperStart([a], "X", 7)).toBe(7);
  });
});

describe("moveUpperPiece", () => {
  it("does not mutate the input array", () => {
    const a = piece("A", 0, 5);
    const input = [a];
    const result = moveUpperPiece(input, "A", 3);
    expect(input[0]).toBe(a);
    expect(a.start).toBe(0);
    expect(result[0]).not.toBe(a);
    expect(result[0].start).toBe(3);
  });
});

describe("closeGapBefore", () => {
  it("closing B moves it to A's end and leaves A unchanged", () => {
    const a = piece("A", 0, 4);
    const b = piece("B", 6, 3);
    const result = closeGapBefore([a, b], "B");
    expect(result).not.toBeNull();
    expect(result!.find((u) => u.clip.id === "B")!.start).toBe(4);
    expect(result!.find((u) => u.clip.id === "A")!.start).toBe(0);
  });

  it("returns null when B already touches A", () => {
    const a = piece("A", 0, 4);
    const b = piece("B", 4, 3);
    expect(closeGapBefore([a, b], "B")).toBeNull();
  });

  it("returns null for the first piece", () => {
    const a = piece("A", 0, 4);
    const b = piece("B", 6, 3);
    expect(closeGapBefore([a, b], "A")).toBeNull();
  });

  it("returns null for unknown id", () => {
    const a = piece("A", 0, 4);
    expect(closeGapBefore([a], "X")).toBeNull();
  });

  it("closing the third of three moves it to the second's end", () => {
    const a = piece("A", 0, 2);
    const b = piece("B", 5, 2);
    const c = piece("C", 10, 2);
    const result = closeGapBefore([a, b, c], "C");
    expect(result).not.toBeNull();
    expect(result!.find((u) => u.clip.id === "C")!.start).toBe(7);
  });

  it("does not mutate the input array or its pieces", () => {
    const a = piece("A", 0, 4);
    const b = piece("B", 6, 3);
    const input = [a, b];
    const result = closeGapBefore(input, "B");
    expect(result).not.toBeNull();
    expect(input.length).toBe(2);
    expect(input[0]).toBe(a);
    expect(input[1]).toBe(b);
    expect(a.start).toBe(0);
    expect(b.start).toBe(6);
    expect(result![1]).not.toBe(b);
  });
});

describe("addUpperPiece", () => {
  const a = piece("A", 0, 5);
  const b = piece("B", 8, 2);
  const input = [a, b];

  it("length 3, at 2 -> start 5 (fits exactly between A and B)", () => {
    const newClip = clip("C", 3);
    const result = addUpperPiece(input, newClip, 2);
    expect(result.piece.start).toBe(5);
    expect(result.uppers.map((u) => u.clip.id)).toEqual(["A", "C", "B"]);
  });

  it("length 4, at 5 -> start 10", () => {
    const newClip = clip("C", 4);
    const result = addUpperPiece(input, newClip, 5);
    expect(result.piece.start).toBe(10);
    expect(result.uppers.map((u) => u.clip.id)).toEqual(["A", "B", "C"]);
  });

  it("length 2, at 20 -> start 20", () => {
    const newClip = clip("C", 2);
    const result = addUpperPiece(input, newClip, 20);
    expect(result.piece.start).toBe(20);
    expect(result.uppers.map((u) => u.clip.id)).toEqual(["A", "B", "C"]);
  });

  it("length 3, at 8.5 -> start 10", () => {
    const newClip = clip("C", 3);
    const result = addUpperPiece(input, newClip, 8.5);
    expect(result.piece.start).toBe(10);
    expect(result.uppers.map((u) => u.clip.id)).toEqual(["A", "B", "C"]);
  });

  it("no pieces, at 4 -> start 4", () => {
    const newClip = clip("C", 3);
    const result = addUpperPiece([], newClip, 4);
    expect(result.piece.start).toBe(4);
    expect(result.uppers).toHaveLength(1);
  });

  it("does not mutate the input array", () => {
    const newClip = clip("C", 3);
    const inputCopy = [...input];
    addUpperPiece(input, newClip, 2);
    expect(input).toEqual(inputCopy);
    expect(input[0]).toBe(a);
    expect(input[1]).toBe(b);
  });

  it("mutes the new piece when all existing pieces are muted", () => {
    const mutedA = { ...a, muted: true };
    const mutedB = { ...b, muted: true };
    const newClip = clip("C", 3);
    const result = addUpperPiece([mutedA, mutedB], newClip, 2);
    expect(result.piece.muted).toBe(true);
  });

  it("does not mute the new piece when not all existing pieces are muted", () => {
    const mutedA = { ...a, muted: true };
    const newClip = clip("C", 3);
    const result = addUpperPiece([mutedA, b], newClip, 2);
    expect(result.piece.muted).toBeUndefined();
  });

  it("result is sorted by start", () => {
    const newClip = clip("C", 3);
    const result = addUpperPiece(input, newClip, 2);
    const starts = result.uppers.map((u) => u.start);
    expect(starts).toEqual([...starts].sort((x, y) => x - y));
  });
});

describe("normalizeProject uppers", () => {
  it("returns uppers of length 1 when only upper is set", () => {
    const p = createProject({ name: "t" });
    (p as unknown as { upper: UpperClip }).upper = piece("A", 0, 5);
    const n = normalizeProject(p);
    expect(n.uppers).toHaveLength(1);
    expect(n.uppers![0].clip.id).toBe("A");
    expect("upper" in n).toBe(false);
  });

  it("keeps uppers when set", () => {
    const p = createProject({ name: "t" });
    p.uppers = [piece("A", 0, 5), piece("B", 6, 4)];
    const n = normalizeProject(p);
    expect(n.uppers).toHaveLength(2);
  });

  it("gives [] when neither is set", () => {
    const p = createProject({ name: "t" });
    const n = normalizeProject(p);
    expect(n.uppers).toEqual([]);
  });
});

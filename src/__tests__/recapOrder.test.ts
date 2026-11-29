import { describe, expect, it } from "vitest";
import { currentOrder, moveId, orderedRanges } from "@/lib/recap/order";
import type { MomentEdit } from "@/lib/recap/momentEdits";
import type { Cue } from "@/lib/recap/trailerRanges";

describe("currentOrder", () => {
  const laughs = [
    { id: "a", start: 10, end: 15 },
    { id: "b", start: 5, end: 8 },
    { id: "c", start: 20, end: 25 },
  ];
  const kept = ["a", "b", "c"];

  it("automatic order without opensWith", () => {
    expect(currentOrder([], laughs, kept, null)).toEqual(["a", "b", "c"]);
  });

  it("automatic order with opensWith", () => {
    expect(currentOrder([], laughs, kept, "c")).toEqual(["c", "b", "a"]);
  });

  it("custom order drops unkept and appends new kept", () => {
    const order = ["c", "d", "a"];
    // "d" is not in kept, so it is dropped.
    // "b" is kept but not in order, so it is appended sorted by start (start 5).
    // Result: c, a, b
    expect(currentOrder(order, laughs, kept, null)).toEqual(["c", "a", "b"]);
  });
});

describe("moveId", () => {
  const ids = ["a", "b", "c"];

  it("moves up", () => {
    expect(moveId(ids, "b", -1)).toEqual(["b", "a", "c"]);
  });

  it("moves down", () => {
    expect(moveId(ids, "b", 1)).toEqual(["a", "c", "b"]);
  });

  it("does not move past start", () => {
    expect(moveId(ids, "a", -1)).toEqual(["a", "b", "c"]);
  });

  it("does not move past end", () => {
    expect(moveId(ids, "c", 1)).toEqual(["a", "b", "c"]);
  });
});

describe("orderedRanges", () => {
  const cues: Cue[] = [];
  const duration = 100;

  it("keeps a later-in-show moment first", () => {
    const laughs = [
      { id: "a", start: 10, end: 15 },
      { id: "b", start: 20, end: 25 },
    ];
    const edits: Record<string, MomentEdit> = {
      a: { pieces: [{ start: 10, end: 15 }] },
      b: { pieces: [{ start: 20, end: 25 }] },
    };
    const ids = ["b", "a"];
    expect(orderedRanges(ids, laughs, edits, cues, duration)).toEqual([
      { start: 20, end: 25 },
      { start: 10, end: 15 },
    ]);
  });

  it("overlapping moments do not repeat footage", () => {
    const laughs = [
      { id: "a", start: 10, end: 20 },
      { id: "b", start: 15, end: 25 },
    ];
    const edits: Record<string, MomentEdit> = {
      a: { pieces: [{ start: 10, end: 20 }] },
      b: { pieces: [{ start: 15, end: 25 }] },
    };
    const ids = ["a", "b"];
    // a plays 10-20.
    // b wants 15-25. 15 is inside used [10,20], so start moves to 20.
    // Result: 10-20, 20-25
    expect(orderedRanges(ids, laughs, edits, cues, duration)).toEqual([
      { start: 10, end: 20 },
      { start: 20, end: 25 },
    ]);
  });
});

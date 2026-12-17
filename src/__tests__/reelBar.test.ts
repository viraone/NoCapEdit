import { describe, it, expect } from "vitest";
import { barBlocks } from "@/lib/coach/reelBar";

const pieces = [
  { start: 0, end: 5.46 },
  { start: 5.46, end: 13.65 },
  { start: 13.65, end: 21.14 },
  { start: 21.14, end: 26.22 },
];

describe("barBlocks", () => {
  it("inserts new after the piece ending at at", () => {
    const blocks = barBlocks(pieces, 21.14, 7);
    expect(blocks.map((b) => b.kind)).toEqual(["clip", "clip", "clip", "new", "clip"]);
    expect(blocks.map((b) => b.label)).toEqual(["1", "2", "3", "new", "4"]);
    const sum = blocks.reduce((s, b) => s + b.fraction, 0);
    expect(sum).toBeCloseTo(1);
  });

  it("at 0 puts new first", () => {
    const blocks = barBlocks(pieces, 0, 7);
    expect(blocks[0].kind).toBe("new");
    expect(blocks[0].label).toBe("new");
  });

  it("at the end puts new last", () => {
    const blocks = barBlocks(pieces, 26.22, 7);
    expect(blocks[blocks.length - 1].kind).toBe("new");
  });

  it("empty pieces with seconds returns single new block", () => {
    const blocks = barBlocks([], 0, 5);
    expect(blocks).toEqual([{ kind: "new", label: "new", fraction: 1 }]);
  });

  it("empty pieces with zero seconds returns empty", () => {
    const blocks = barBlocks([], 0, 0);
    expect(blocks).toEqual([]);
  });

  it("straddled piece stays whole and new goes after it", () => {
    const blocks = barBlocks(pieces, 10, 7);
    const kinds = blocks.map((b) => b.kind);
    const labels = blocks.map((b) => b.label);
    expect(kinds).toEqual(["clip", "clip", "new", "clip", "clip"]);
    expect(labels).toEqual(["1", "2", "new", "3", "4"]);
  });
});

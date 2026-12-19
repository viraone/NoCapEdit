import { describe, it, expect } from "vitest";
import { cleanPick } from "@/lib/coach/cleanCuts";
import type { BestPart } from "@/lib/chat/chatBridge";

function makeBestPart(
  pieces: { start: number; end: number; words: string; label?: string; cuts?: { start: number; end: number }[] }[],
  checks?: { id: string; label: string; state: string; note: string }[]
): BestPart {
  const first = pieces[0];
  const last = pieces[pieces.length - 1];
  return {
    start: first.start,
    end: last.end,
    why: "test",
    words: pieces.map((p) => p.words).join(" "),
    pieces: pieces as BestPart["pieces"],
    checks: checks || [
      { id: "length", label: "10 to 30 seconds", state: "pass", note: "17 s" },
    ],
  } as BestPart;
}

describe("cleanPick", () => {
  it("piece 52.82-70, gaps [{start:51.9,end:52.6},{start:54.65,end:61}] -> start 52.5, one cut {54.85, 60.8}, startsMoved 1", () => {
    const pick = makeBestPart([
      { start: 52.82, end: 70, words: "hello world" },
    ]);
    const gaps = [
      { start: 51.9, end: 52.6 },
      { start: 54.65, end: 61 },
    ];
    const result = cleanPick(pick, gaps, 100, { min: 10, max: 30 });

    expect(result.changed).toBe(true);
    expect(result.startsMoved).toBe(1);
    expect(result.pick.pieces[0].start).toBeCloseTo(52.5, 2);
    expect(result.pick.pieces[0].cuts).toBeDefined();
    expect(result.pick.pieces[0].cuts!.length).toBe(1);
    expect(result.pick.pieces[0].cuts![0].start).toBeCloseTo(54.85, 2);
    expect(result.pick.pieces[0].cuts![0].end).toBeCloseTo(60.8, 2);
  });

  it("piece starting inside a gap (10-20, gap 9.5-11) -> start 10.9", () => {
    const pick = makeBestPart([
      { start: 10, end: 20, words: "hello" },
    ]);
    const gaps = [{ start: 9.5, end: 11 }];
    const result = cleanPick(pick, gaps, 100, { min: 5, max: 30 });

    expect(result.changed).toBe(true);
    expect(result.pick.pieces[0].start).toBeCloseTo(10.9, 2);
  });

  it("end inside a gap (10-20, gap 18-25) -> end 18.15", () => {
    const pick = makeBestPart([
      { start: 10, end: 20, words: "hello" },
    ]);
    const gaps = [{ start: 18, end: 25 }];
    const result = cleanPick(pick, gaps, 100, { min: 5, max: 30 });

    expect(result.changed).toBe(true);
    expect(result.pick.pieces[0].end).toBeCloseTo(18.15, 2);
  });

  it("end just before a gap (10-20, gap 20.3-22) -> end 20.45", () => {
    const pick = makeBestPart([
      { start: 10, end: 20, words: "hello" },
    ]);
    const gaps = [{ start: 20.3, end: 22 }];
    const result = cleanPick(pick, gaps, 100, { min: 5, max: 30 });

    expect(result.changed).toBe(true);
    expect(result.pick.pieces[0].end).toBeCloseTo(20.45, 2);
  });

  it("a 0.5 s gap inside a piece is not cut", () => {
    const pick = makeBestPart([
      { start: 10, end: 20, words: "hello" },
    ]);
    const gaps = [{ start: 14, end: 14.5 }];
    const result = cleanPick(pick, gaps, 100, { min: 5, max: 30 });

    expect(result.changed).toBe(false);
    expect(result.pick.pieces[0].cuts).toBeUndefined();
  });

  it("no gaps -> changed false and the same pick object", () => {
    const pick = makeBestPart([
      { start: 10, end: 20, words: "hello" },
    ]);
    const result = cleanPick(pick, [], 100, { min: 5, max: 30 });

    expect(result.changed).toBe(false);
    expect(result.pick).toBe(pick);
  });

  it("running cleanPick again on its own result gives changed false", () => {
    const pick = makeBestPart([
      { start: 52.82, end: 70, words: "hello world" },
    ]);
    const gaps = [
      { start: 51.9, end: 52.6 },
      { start: 54.65, end: 61 },
    ];
    const first = cleanPick(pick, gaps, 100, { min: 10, max: 30 });
    expect(first.changed).toBe(true);

    const second = cleanPick(first.pick, gaps, 100, { min: 10, max: 30 });
    expect(second.changed).toBe(false);
  });

  it("piece 52.82-70 with gaps [{start:50.9,end:52.1}] -> start 52.0", () => {
    const pick = makeBestPart([
      { start: 52.82, end: 70, words: "hello world" },
    ]);
    const gaps = [{ start: 50.9, end: 52.1 }];
    const result = cleanPick(pick, gaps, 100, { min: 10, max: 30 });

    expect(result.changed).toBe(true);
    expect(result.pick.pieces[0].start).toBeCloseTo(52.0, 2);
  });

  it("piece 52.82-70 with gaps [{start:51.2,end:51.5}] -> start stays 52.82", () => {
    const pick = makeBestPart([
      { start: 52.82, end: 70, words: "hello world" },
    ]);
    const gaps = [{ start: 51.2, end: 51.5 }];
    const result = cleanPick(pick, gaps, 100, { min: 10, max: 30 });

    expect(result.changed).toBe(false);
    expect(result.pick.pieces[0].start).toBeCloseTo(52.82, 2);
  });
});

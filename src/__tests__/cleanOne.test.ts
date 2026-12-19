import { describe, it, expect } from "vitest";
import { cleanOne } from "@/lib/coach/cleanOne";
import type { BestPart } from "@/lib/chat/chatBridge";

describe("cleanOne", () => {
  it("cleans only the matching piece and keeps others identical", () => {
    const piece1 = {
      start: 0,
      end: 5,
      words: "hello world",
    };
    const piece2 = {
      start: 6,
      end: 10,
      words: "foo bar",
    };

    const pick: BestPart = {
      why: "Test",
      words: "hello world foo bar",
      start: 0,
      end: 10,
      pieces: [piece1, piece2],
      checks: [
        {
          id: "length",
          label: "5 to 15 seconds",
          state: "pass",
          note: "9 s",
        },
      ],
    };

    const gaps = [
      { start: 6, end: 7 },
    ];

    const result = cleanOne(pick, 6, gaps, 20, { min: 5, max: 15 });

    expect(result.changed).toBe(true);
    expect(result.pick.pieces[0]).toBe(piece1);
    expect(result.pick.pieces[1]).not.toBe(piece2);
    expect(result.pick.pieces[1].start).toBeGreaterThan(6);
  });

  it("returns the same pick object when no piece matches start", () => {
    const piece1 = {
      start: 0,
      end: 5,
      words: "hello world",
    };

    const pick: BestPart = {
      why: "Test",
      words: "hello world",
      start: 0,
      end: 5,
      pieces: [piece1],
      checks: [
        {
          id: "length",
          label: "5 to 15 seconds",
          state: "pass",
          note: "5 s",
        },
      ],
    };

    const gaps = [
      { start: 6, end: 7 },
    ];

    const result = cleanOne(pick, 100, gaps, 20, { min: 5, max: 15 });

    expect(result.changed).toBe(false);
    expect(result.pick).toBe(pick);
  });
});

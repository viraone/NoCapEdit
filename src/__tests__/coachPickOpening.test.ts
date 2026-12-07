import { describe, expect, it } from "vitest";
import { pickOpening, type OpeningRow } from "@/lib/coach/pickOpening";

describe("pickOpening", () => {
  it("returns null when there is no 'now' row", () => {
    const rows: OpeningRow[] = [
      { id: "a", level: "strong", good: 10, bad: 0, cutsPromise: false }
    ];
    expect(pickOpening(rows)).toBeNull();
  });

  it("returns null when there are no other rows", () => {
    const rows: OpeningRow[] = [
      { id: "now", level: "weak", good: 1, bad: 5, cutsPromise: false }
    ];
    expect(pickOpening(rows)).toBeNull();
  });

  it("returns null when there are no rows at all", () => {
    expect(pickOpening([])).toBeNull();
  });

  it("returns 'now' when no other row is better", () => {
    const rows: OpeningRow[] = [
      { id: "now", level: "strong", good: 10, bad: 0, cutsPromise: false },
      { id: "a", level: "weak", good: 1, bad: 5, cutsPromise: false }
    ];
    expect(pickOpening(rows)).toEqual({ id: "now", why: "Keep your opening: none of the others scores higher." });
  });

  it("returns 'now' when other rows are equal", () => {
    const rows: OpeningRow[] = [
      { id: "now", level: "okay", good: 5, bad: 2, cutsPromise: false },
      { id: "a", level: "okay", good: 5, bad: 2, cutsPromise: false }
    ];
    expect(pickOpening(rows)).toEqual({ id: "now", why: "Keep your opening: none of the others scores higher." });
  });

  it("picks a better safe row (higher level)", () => {
    const rows: OpeningRow[] = [
      { id: "now", level: "weak", good: 1, bad: 5, cutsPromise: false },
      { id: "a", level: "strong", good: 10, bad: 0, cutsPromise: false }
    ];
    expect(pickOpening(rows)).toEqual({
      id: "a",
      why: "Scores better than your opening now: Strong with 0 to fix, against Weak with 5."
    });
  });

  it("picks a better safe row (same level, fewer bad)", () => {
    const rows: OpeningRow[] = [
      { id: "now", level: "okay", good: 5, bad: 3, cutsPromise: false },
      { id: "a", level: "okay", good: 5, bad: 1, cutsPromise: false }
    ];
    expect(pickOpening(rows)).toEqual({
      id: "a",
      why: "Scores better than your opening now: Okay with 1 to fix, against Okay with 3."
    });
  });

  it("picks a better safe row (same level, same bad, more good)", () => {
    const rows: OpeningRow[] = [
      { id: "now", level: "okay", good: 5, bad: 1, cutsPromise: false },
      { id: "a", level: "okay", good: 8, bad: 1, cutsPromise: false }
    ];
    expect(pickOpening(rows)).toEqual({
      id: "a",
      why: "Scores better than your opening now: more checks pass."
    });
  });

  it("ignores risky rows when picking the best safe row", () => {
    const rows: OpeningRow[] = [
      { id: "now", level: "weak", good: 1, bad: 5, cutsPromise: false },
      { id: "safe", level: "okay", good: 5, bad: 2, cutsPromise: false },
      { id: "risky", level: "strong", good: 10, bad: 0, cutsPromise: true }
    ];
    expect(pickOpening(rows)).toEqual({
      id: "safe",
      why: "Scores better than your opening now: Okay with 2 to fix, against Weak with 5."
    });
  });

  it("returns 'now' with 'cuts the line' message when a risky row is better but no safe row is better", () => {
    const rows: OpeningRow[] = [
      { id: "now", level: "weak", good: 1, bad: 5, cutsPromise: false },
      { id: "risky", level: "strong", good: 10, bad: 0, cutsPromise: true }
    ];
    expect(pickOpening(rows)).toEqual({
      id: "now",
      why: "Keep your opening: the higher-scoring one cuts the line your reel is about."
    });
  });

  it("returns 'now' with 'cuts the line' message when a risky row is better and a safe row is equal", () => {
    const rows: OpeningRow[] = [
      { id: "now", level: "okay", good: 5, bad: 2, cutsPromise: false },
      { id: "safe", level: "okay", good: 5, bad: 2, cutsPromise: false },
      { id: "risky", level: "strong", good: 10, bad: 0, cutsPromise: true }
    ];
    expect(pickOpening(rows)).toEqual({
      id: "now",
      why: "Keep your opening: the higher-scoring one cuts the line your reel is about."
    });
  });

  it("returns 'now' with 'none of the others' message when no row is better", () => {
    const rows: OpeningRow[] = [
      { id: "now", level: "strong", good: 10, bad: 0, cutsPromise: false },
      { id: "safe", level: "weak", good: 1, bad: 5, cutsPromise: false },
      { id: "risky", level: "weak", good: 1, bad: 5, cutsPromise: true }
    ];
    expect(pickOpening(rows)).toEqual({
      id: "now",
      why: "Keep your opening: none of the others scores higher."
    });
  });

  it("picks the earliest best safe row on tie", () => {
    const rows: OpeningRow[] = [
      { id: "now", level: "weak", good: 1, bad: 5, cutsPromise: false },
      { id: "a", level: "strong", good: 10, bad: 0, cutsPromise: false },
      { id: "b", level: "strong", good: 10, bad: 0, cutsPromise: false }
    ];
    expect(pickOpening(rows)).toEqual({
      id: "a",
      why: "Scores better than your opening now: Strong with 0 to fix, against Weak with 5."
    });
  });
});

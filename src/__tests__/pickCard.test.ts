import { describe, it, expect } from "vitest";
import { clock, goalLine, pieceHeading, checkGroups } from "@/lib/coach/pickCard";
import type { CutPieceInfo, CutCheck } from "@/lib/chat/chatBridge";

describe("clock", () => {
  it("formats seconds correctly", () => {
    expect(clock(2)).toBe("0:02");
    expect(clock(175)).toBe("2:55");
    expect(clock(0)).toBe("0:00");
    expect(clock(60)).toBe("1:00");
    expect(clock(61)).toBe("1:01");
    expect(clock(2.4)).toBe("0:02");
    expect(clock(2.6)).toBe("0:03");
  });
});

describe("goalLine", () => {
  it("handles over goal", () => {
    expect(goalLine(32, 15, 30)).toEqual({ text: "2 s over the 15 to 30 goal", ok: false });
  });

  it("handles under goal", () => {
    expect(goalLine(12, 15, 30)).toEqual({ text: "3 s under the 15 to 30 goal", ok: false });
  });

  it("handles inside goal", () => {
    expect(goalLine(20, 15, 30)).toEqual({ text: "inside the 15 to 30 goal", ok: true });
    expect(goalLine(30, 15, 30)).toEqual({ text: "inside the 15 to 30 goal", ok: true });
    expect(goalLine(15, 15, 30)).toEqual({ text: "inside the 15 to 30 goal", ok: true });
  });

  it("rounds numbers", () => {
    expect(goalLine(30.4, 15, 30)).toEqual({ text: "inside the 15 to 30 goal", ok: true });
    expect(goalLine(30.6, 15, 30)).toEqual({ text: "1 s over the 15 to 30 goal", ok: false });
  });
});

describe("pieceHeading", () => {
  it("formats with label", () => {
    const piece: CutPieceInfo = { start: 2, end: 5, label: "Opening", words: "test" };
    expect(pieceHeading(0, piece)).toBe("1 · Opening · 3 s · at 0:02");
  });

  it("omits label when missing", () => {
    const piece: CutPieceInfo = { start: 2, end: 5, words: "test" };
    expect(pieceHeading(0, piece)).toBe("1 · 3 s · at 0:02");
  });

  it("ensures at least 1 second", () => {
    const piece: CutPieceInfo = { start: 2, end: 2.4, label: "Test", words: "test" };
    expect(pieceHeading(0, piece)).toBe("1 · Test · 1 s · at 0:02");
  });

  it("uses correct index", () => {
    const piece: CutPieceInfo = { start: 10, end: 15, label: "Mid", words: "test" };
    expect(pieceHeading(2, piece)).toBe("3 · Mid · 5 s · at 0:10");
  });
});

describe("checkGroups", () => {
  it("groups length check", () => {
    const checks: CutCheck[] = [
      { id: "length", label: "Length", state: "check", note: "32" },
    ];
    expect(checkGroups(checks, 30).toFix).toEqual(["2 seconds too long"]);
  });

  it("groups length check singular", () => {
    const checks: CutCheck[] = [
      { id: "length", label: "Length", state: "check", note: "31" },
    ];
    expect(checkGroups(checks, 30).toFix).toEqual(["1 second too long"]);
  });

  it("groups length check not over max", () => {
    const checks: CutCheck[] = [
      { id: "length", label: "Length", state: "check", note: "20" },
    ];
    expect(checkGroups(checks, 30).toFix).toEqual(["Length (20)"]);
  });

  it("groups opening check", () => {
    const checks: CutCheck[] = [
      { id: "opening", label: "Opening", state: "check", note: 'Starts with "this"' },
    ];
    expect(checkGroups(checks, 30).toFix).toEqual(['The opening starts with "this"']);
  });

  it("groups opening check without Starts prefix", () => {
    const checks: CutCheck[] = [
      { id: "opening", label: "Opening", state: "check", note: 'Begins with "this"' },
    ];
    expect(checkGroups(checks, 30).toFix).toEqual(['The opening Begins with "this"']);
  });

  it("groups sentences check", () => {
    const checks: CutCheck[] = [
      { id: "sentences", label: "Sentences", state: "check", note: "Too many" },
    ];
    expect(checkGroups(checks, 30).toFix).toEqual(["Too many"]);
  });

  it("groups other check with note", () => {
    const checks: CutCheck[] = [
      { id: "other", label: "Other", state: "check", note: "Something" },
    ];
    expect(checkGroups(checks, 30).toFix).toEqual(["Other: Something"]);
  });

  it("groups other check without note", () => {
    const checks: CutCheck[] = [
      { id: "other", label: "Other", state: "check", note: "" },
    ];
    expect(checkGroups(checks, 30).toFix).toEqual(["Other"]);
  });

  it("groups pass", () => {
    const checks: CutCheck[] = [
      { id: "pass1", label: "Pass1", state: "pass", note: "" },
    ];
    expect(checkGroups(checks, 30).passed).toEqual(["Pass1"]);
  });

  it("groups notChecked picture", () => {
    const checks: CutCheck[] = [
      { id: "picture", label: "Picture", state: "notChecked", note: "" },
    ];
    expect(checkGroups(checks, 30).notChecked).toEqual(["Pictures not checked"]);
  });

  it("groups notChecked other", () => {
    const checks: CutCheck[] = [
      { id: "other", label: "Other", state: "notChecked", note: "" },
    ];
    expect(checkGroups(checks, 30).notChecked).toEqual(["Other (not checked)"]);
  });

  it("handles mixed states", () => {
    const checks: CutCheck[] = [
      { id: "length", label: "Length", state: "check", note: "32" },
      { id: "pass1", label: "Pass1", state: "pass", note: "" },
      { id: "picture", label: "Picture", state: "notChecked", note: "" },
    ];
    const res = checkGroups(checks, 30);
    expect(res.toFix).toEqual(["2 seconds too long"]);
    expect(res.passed).toEqual(["Pass1"]);
    expect(res.notChecked).toEqual(["Pictures not checked"]);
  });
});

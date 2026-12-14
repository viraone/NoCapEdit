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

  it("groups opening check Starts with this with opening", () => {
    const checks: CutCheck[] = [
      { id: "opening", label: "Opening", state: "check", note: 'Starts with "this"' },
    ];
    expect(checkGroups(checks, 30, "This changed everything for us").toFix).toEqual([
      'The first line, "This changed everything for us", starts with "this", and a new viewer can\'t tell what that means yet. Start on a line that names it.',
    ]);
  });

  it("groups opening check Starts with this without opening", () => {
    const checks: CutCheck[] = [
      { id: "opening", label: "Opening", state: "check", note: 'Starts with "this"' },
    ];
    expect(checkGroups(checks, 30).toFix).toEqual([
      'The first line starts with "this", and a new viewer can\'t tell what that means yet. Start on a line that names it.',
    ]);
  });

  it("groups opening check Starts with other word without opening", () => {
    const checks: CutCheck[] = [
      { id: "opening", label: "Opening", state: "check", note: 'Starts with "so"' },
    ];
    expect(checkGroups(checks, 30).toFix).toEqual([
      'The first line starts with "so", and a new viewer can\'t tell what that means yet. Start on a line that names it.',
    ]);
  });

  it("groups opening check Begins with this with opening", () => {
    const checks: CutCheck[] = [
      { id: "opening", label: "Opening", state: "check", note: 'Begins with "this"' },
    ];
    expect(checkGroups(checks, 30, "This is great").toFix).toEqual([
      'The first line, "This is great", starts with "this", and a new viewer can\'t tell what that means yet. Start on a line that names it.',
    ]);
  });

  it("groups opening check Begins with this without opening", () => {
    const checks: CutCheck[] = [
      { id: "opening", label: "Opening", state: "check", note: 'Begins with "this"' },
    ];
    expect(checkGroups(checks, 30).toFix).toEqual([
      'The first line starts with "this", and a new viewer can\'t tell what that means yet. Start on a line that names it.',
    ]);
  });

  it("groups opening check points back with opening", () => {
    const checks: CutCheck[] = [
      { id: "opening", label: "Opening", state: "fail", note: "It points back to something" },
    ];
    expect(checkGroups(checks, 30, "It also works on the old sofa").toFix).toEqual([
      'The first line, "It also works on the old…", carries on from something said before, so a new viewer won\'t follow it. Start on a line that makes sense by itself.',
    ]);
  });

  it("groups opening check points back without opening", () => {
    const checks: CutCheck[] = [
      { id: "opening", label: "Opening", state: "fail", note: "It points back to something" },
    ];
    expect(checkGroups(checks, 30).toFix).toEqual([
      "The first line carries on from something said before, so a new viewer won't follow it. Start on a line that makes sense by itself.",
    ]);
  });

  it("groups opening check does not say what it is about with opening", () => {
    const checks: CutCheck[] = [
      { id: "opening", label: "Opening", state: "fail", note: "It does not say what it is about" },
    ];
    expect(checkGroups(checks, 30, "You have to see this").toFix).toEqual([
      'The first line, "You have to see this", doesn\'t say what the video is about. Start on a line that names it.',
    ]);
  });

  it("groups opening check does not say what it is about without opening", () => {
    const checks: CutCheck[] = [
      { id: "opening", label: "Opening", state: "fail", note: "It does not say what it is about" },
    ];
    expect(checkGroups(checks, 30).toFix).toEqual([
      "The first line doesn't say what the video is about. Start on a line that names it.",
    ]);
  });

  it("groups opening check other note unchanged", () => {
    const checks: CutCheck[] = [
      { id: "opening", label: "Opening", state: "check", note: "Something else" },
    ];
    expect(checkGroups(checks, 30).toFix).toEqual(["The opening Something else"]);
  });

  it("quotes first 6 words with ellipsis when more than 6", () => {
    const checks: CutCheck[] = [
      { id: "opening", label: "Opening", state: "fail", note: "It points back to something" },
    ];
    expect(checkGroups(checks, 30, "one two three four five six seven eight").toFix).toEqual([
      'The first line, "one two three four five six…", carries on from something said before, so a new viewer won\'t follow it. Start on a line that makes sense by itself.',
    ]);
  });

  it("quotes 6 words or fewer without ellipsis", () => {
    const checks: CutCheck[] = [
      { id: "opening", label: "Opening", state: "fail", note: "It points back to something" },
    ];
    expect(checkGroups(checks, 30, "one two three four five six").toFix).toEqual([
      'The first line, "one two three four five six", carries on from something said before, so a new viewer won\'t follow it. Start on a line that makes sense by itself.',
    ]);
  });

  it("strips trailing punctuation before ellipsis", () => {
    const checks: CutCheck[] = [
      { id: "opening", label: "Opening", state: "fail", note: "It points back to something" },
    ];
    expect(checkGroups(checks, 30, "one two three four five six. seven").toFix).toEqual([
      'The first line, "one two three four five six…", carries on from something said before, so a new viewer won\'t follow it. Start on a line that makes sense by itself.',
    ]);
  });

  it("strips trailing punctuation without ellipsis", () => {
    const checks: CutCheck[] = [
      { id: "opening", label: "Opening", state: "fail", note: "It points back to something" },
    ];
    expect(checkGroups(checks, 30, "one two three four five six.").toFix).toEqual([
      'The first line, "one two three four five six", carries on from something said before, so a new viewer won\'t follow it. Start on a line that makes sense by itself.',
    ]);
  });

  it("collapses whitespace in opening", () => {
    const checks: CutCheck[] = [
      { id: "opening", label: "Opening", state: "fail", note: "It points back to something" },
    ];
    expect(checkGroups(checks, 30, "  one   two  three  ").toFix).toEqual([
      'The first line, "one two three", carries on from something said before, so a new viewer won\'t follow it. Start on a line that makes sense by itself.',
    ]);
  });

  it("treats blank opening as missing", () => {
    const checks: CutCheck[] = [
      { id: "opening", label: "Opening", state: "fail", note: "It points back to something" },
    ];
    expect(checkGroups(checks, 30, "   ").toFix).toEqual([
      "The first line carries on from something said before, so a new viewer won't follow it. Start on a line that makes sense by itself.",
    ]);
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

  it("groups banned words fail with empty note", () => {
    const checks: CutCheck[] = [
      { id: "claims", label: "No banned words said", state: "fail", note: "" },
    ];
    expect(checkGroups(checks, 30).toFix).toEqual([
      "A piece says a word TikTok may not like. Change that piece to leave the word out.",
    ]);
  });

  it("groups prices fail with empty note", () => {
    const checks: CutCheck[] = [
      { id: "prices", label: "No prices", state: "fail", note: "" },
    ];
    expect(checkGroups(checks, 30).toFix).toEqual([
      "A piece says a price. Change that piece to leave the price out.",
    ]);
  });

  it("groups banned words check with empty note", () => {
    const checks: CutCheck[] = [
      { id: "claims", label: "No banned words said", state: "check", note: "" },
    ];
    expect(checkGroups(checks, 30).toFix).toEqual([
      "A piece says a word TikTok may not like. Change that piece to leave the word out.",
    ]);
  });

  it("groups prices check with empty note", () => {
    const checks: CutCheck[] = [
      { id: "prices", label: "No prices", state: "check", note: "" },
    ];
    expect(checkGroups(checks, 30).toFix).toEqual([
      "A piece says a price. Change that piece to leave the price out.",
    ]);
  });

  it("groups banned words pass shows label", () => {
    const checks: CutCheck[] = [
      { id: "claims", label: "No banned words said", state: "pass", note: "" },
    ];
    expect(checkGroups(checks, 30).passed).toEqual(["No banned words said"]);
  });

  it("groups prices pass shows label", () => {
    const checks: CutCheck[] = [
      { id: "prices", label: "No prices", state: "pass", note: "" },
    ];
    expect(checkGroups(checks, 30).passed).toEqual(["No prices"]);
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

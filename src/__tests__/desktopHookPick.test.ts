import { describe, expect, it } from "vitest";
import { hookMessages, parseHookReply, applyHook } from "../../desktop/lib/hookPick.mjs";
import { lineFlags } from "../../desktop/lib/cutPieces.mjs";

const pieces = [
  { start: 25, end: 34, words: "I put it next to the box", label: "Opening" },
  { start: 42, end: 50, words: "It has a fan and a filter", label: "Why" },
  { start: 64, end: 70, words: "Within the first day I was surprised by the results", label: "Proof" },
  { start: 91, end: 95, words: "Everyone in the house noticed", label: "Ending" },
];

const marked = [
  { n: 1, start: 25, end: 34, text: "x", allowed: true, canOpen: true },
  { n: 2, start: 42, end: 50, text: "x", allowed: true, canOpen: true },
  { n: 3, start: 64, end: 70, text: "x", allowed: true, canOpen: true },
  { n: 4, start: 91, end: 95, text: "x", allowed: true, canOpen: true },
];

const pick = {
  start: 25,
  end: 95,
  words: "w",
  why: "y",
  pieces,
  checks: [],
  screenWords: "s",
};

describe("hookMessages", () => {
  it("returns two messages with expected content", () => {
    const result = hookMessages(pieces, "cat litter");
    expect(result).toHaveLength(2);
    expect(result[0].role).toBe("system");
    expect(result[1].role).toBe("user");
    expect(result[1].content).toContain("1. (9 s) I put it next to the box");
    expect(result[1].content).toContain("3. (6 s) Within the first day I was surprised by the results");
    expect(result[1].content).toContain("cat litter");
    expect(result[0].content).toContain("other than piece 1");
  });

  it("omits About line when about is empty", () => {
    const result = hookMessages(pieces, "");
    expect(result[1].content).not.toContain("About the video");
  });
});

describe("parseHookReply", () => {
  it("parses valid hook numbers", () => {
    expect(parseHookReply('{"hook": 3}', 4)).toBe(3);
    expect(parseHookReply('Sure: {"hook": "3"}', 4)).toBe(3);
    expect(parseHookReply('```json\n{"hook": 2}\n```', 4)).toBe(2);
  });

  it("returns 0 for invalid or out-of-range values", () => {
    expect(parseHookReply('{"hook": 0}', 4)).toBe(0);
    expect(parseHookReply('{"hook": 1}', 4)).toBe(0);
    expect(parseHookReply('{"hook": 5}', 4)).toBe(0);
    expect(parseHookReply('{"hook": 2.5}', 4)).toBe(0);
    expect(parseHookReply("no json here", 4)).toBe(0);
    expect(parseHookReply("{bad json}", 4)).toBe(0);
    expect(parseHookReply(undefined, 4)).toBe(0);
    expect(parseHookReply("", 4)).toBe(0);
  });
});

describe("applyHook", () => {
  it("applies hook label and adjusts Why label when Why already exists", () => {
    const result = applyHook(pick, 3, marked);
    expect(result).not.toBe(pick);
    expect(result.pieces[2].label).toBe("Hook");
    expect(result.pieces[0].label).toBeUndefined();
    expect(result.pieces[1].label).toBe("Why");
    expect(result.pieces[3].label).toBe("Ending");
    expect(pick.pieces[0].label).toBe("Opening");
    expect(result).toMatchObject({ why: "y", checks: [], screenWords: "s" });
  });

  it("assigns Why to first piece when no other piece has Why", () => {
    const pieces2 = pieces.map((p, i) => (i === 1 ? { ...p, label: "Proof" } : p));
    const pick2 = { ...pick, pieces: pieces2 };
    const result = applyHook(pick2, 3, marked);
    expect(result.pieces[0].label).toBe("Why");
    expect(result.pieces[2].label).toBe("Hook");
  });

  it("returns same object for invalid n or marked conditions", () => {
    expect(applyHook(pick, 1, marked)).toBe(pick);
    expect(applyHook(pick, 5, marked)).toBe(pick);
    expect(applyHook(pick, 0, marked)).toBe(pick);
    expect(applyHook(pick, 2.5, marked)).toBe(pick);

    const piecesLong = pieces.map((p, i) => (i === 2 ? { ...p, end: 75 } : p));
    const pickLong = { ...pick, pieces: piecesLong };
    expect(applyHook(pickLong, 3, marked)).toBe(pickLong);

    expect(applyHook(pick, 3, undefined)).toBe(pick);
    expect(applyHook(pick, 3, [])).toBe(pick);

    const markedNoOpen = marked.map((m) => (m.n === 3 ? { ...m, canOpen: false } : m));
    expect(applyHook(pick, 3, markedNoOpen)).toBe(pick);

    const markedNoAllowed = marked.map((m) => (m.n === 3 ? { ...m, allowed: false } : m));
    expect(applyHook(pick, 3, markedNoAllowed)).toBe(pick);

    const markedFar = marked.map((m) => (m.n === 3 ? { ...m, start: 65 } : m));
    expect(applyHook(pick, 3, markedFar)).toBe(pick);
  });

  it("recomputes opening check for pass case", () => {
    const textPass = "The purifier took the smell out of my whole house.";
    expect(lineFlags(textPass).namesSubject).toBe(true);
    expect(lineFlags(textPass).vague).toBe(false);

    const markedPass = marked.map((m) => (m.n === 3 ? { ...m, text: textPass } : m));
    const pickWithChecks = {
      ...pick,
      checks: [
        { id: "opening", label: "The opening makes sense on its own", state: "fail", note: "It points back to something" },
        { id: "length", label: "l", state: "pass", note: "n" },
      ],
    };
    const result = applyHook(pickWithChecks, 3, markedPass);
    const opening = result.checks?.find((c) => c.id === "opening");
    expect(opening?.state).toBe("pass");
    expect(opening?.note).toBe("");
    const length = result.checks?.find((c) => c.id === "length");
    expect(length?.state).toBe("pass");
    expect(length?.note).toBe("n");
  });

  it("recomputes opening check for fail case", () => {
    const textFail = "Within the first day it was gone.";
    expect(lineFlags(textFail).namesSubject).toBe(false);

    const markedFail = marked.map((m) => (m.n === 3 ? { ...m, text: textFail } : m));
    const pickWithChecks = {
      ...pick,
      checks: [
        { id: "opening", label: "The opening makes sense on its own", state: "fail", note: "It points back to something" },
        { id: "length", label: "l", state: "pass", note: "n" },
      ],
    };
    const result = applyHook(pickWithChecks, 3, markedFail);
    const opening = result.checks?.find((c) => c.id === "opening");
    expect(opening?.state).toBe("fail");
    expect(opening?.note).toBe("It does not say what it is about");
  });

  it("does not mutate original pick checks", () => {
    const textPass = "The purifier took the smell out of my whole house.";
    const markedPass = marked.map((m) => (m.n === 3 ? { ...m, text: textPass } : m));
    const originalChecks = [
      { id: "opening", label: "The opening makes sense on its own", state: "fail", note: "It points back to something" },
      { id: "length", label: "l", state: "pass", note: "n" },
    ];
    const pickWithChecks = { ...pick, checks: originalChecks };
    applyHook(pickWithChecks, 3, markedPass);
    expect(originalChecks[0].state).toBe("fail");
    expect(originalChecks[0].note).toBe("It points back to something");
  });

  it("works when pick has no checks field", () => {
    const pickNoChecks = { ...pick, checks: undefined };
    const result = applyHook(pickNoChecks, 3, marked);
    expect(result.pieces[2].label).toBe("Hook");
  });
});

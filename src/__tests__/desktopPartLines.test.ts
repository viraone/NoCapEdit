import { describe, it, expect } from "vitest";
import { partMessages, parsePartReply } from "../../desktop/lib/partLines.mjs";

describe("partMessages", () => {
  it("returns system and user messages", () => {
    const lines = [
      { start: 0, end: 1, text: "Hello." },
      { start: 1, end: 2, text: "World." },
    ];
    const msgs = partMessages(lines, "Opening");
    expect(msgs).toHaveLength(2);
    expect(msgs[0].role).toBe("system");
    expect(msgs[1].role).toBe("user");
    expect(msgs[1].content).toBe("1. Hello.\n2. World.");
  });

  it("system contains part name", () => {
    const lines = [
      { start: 0, end: 1, text: "Hello." },
    ];
    const msgs = partMessages(lines, "Proof");
    expect(msgs[0].content).toContain("Proof");
  });

  it("with off ['interviewer'] no message contains interviewer's sentences", () => {
    const lines = [
      { start: 0, end: 1, text: "Hello." },
    ];
    const msgs = partMessages(lines, "Opening", ["interviewer"]);
    expect(msgs[0].content).not.toContain("interviewer's sentences");
    expect(msgs[1].content).not.toContain("interviewer's sentences");
  });

  it("with no off argument it contains interviewer's sentences", () => {
    const lines = [
      { start: 0, end: 1, text: "Hello." },
    ];
    const msgs = partMessages(lines, "Opening");
    expect(msgs[0].content).toContain("interviewer's sentences");
  });

  it("with off ['ending'] it contains interviewer's sentences", () => {
    const lines = [
      { start: 0, end: 1, text: "Hello." },
    ];
    const msgs = partMessages(lines, "Opening", ["ending"]);
    expect(msgs[0].content).toContain("interviewer's sentences");
  });
});

describe("parsePartReply", () => {
  const lines = [
    { start: 0, end: 1, text: "Line 1." },
    { start: 1, end: 2, text: "Line 2." },
    { start: 2, end: 3, text: "Line 3." },
    { start: 3, end: 4, text: "Line 4." },
  ];

  it("parses lines array", () => {
    const content = JSON.stringify({
      lines: [[1, 1], [2, 2]],
    });
    const res = parsePartReply(content, lines);
    expect(res).not.toBeNull();
    expect(res).toHaveLength(2);
    expect(res![0].words).toBe("Line 1.");
    expect(res![1].words).toBe("Line 2.");
  });

  it("empty lines array gives empty result", () => {
    const content = JSON.stringify({
      lines: [],
    });
    const res = parsePartReply(content, lines);
    expect(res).toEqual([]);
  });

  it("drops invalid entries", () => {
    const content = JSON.stringify({
      lines: [[0, 1], [3, 2], "bad", [1, 99], [1, 2]],
    });
    const res = parsePartReply(content, lines);
    expect(res).not.toBeNull();
    expect(res).toHaveLength(1);
    expect(res![0].words).toBe("Line 1. Line 2.");
  });

  it("returns null for non-json", () => {
    expect(parsePartReply("not json", lines)).toBeNull();
  });

  it("returns null for empty object", () => {
    expect(parsePartReply("{}", lines)).toBeNull();
  });
});

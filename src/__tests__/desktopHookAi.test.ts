import { describe, expect, it } from "vitest";
import { hookFromReply, hookMessages, validHookAsk } from "../../desktop/lib/hookAi.mjs";

describe("validHookAsk", () => {
  it("accepts a good array", () => {
    expect(validHookAsk([{ text: "hello world", seconds: 8 }])).toBe(true);
    expect(validHookAsk([{ text: "a", seconds: 0 }, { text: "b", seconds: 120 }])).toBe(true);
  });

  it("rejects an empty array", () => {
    expect(validHookAsk([])).toBe(false);
  });

  it("rejects 13 items", () => {
    expect(validHookAsk(Array.from({ length: 13 }, (_, i) => ({ text: `m ${i}`, seconds: 1 })))).toBe(false);
  });

  it("rejects a non-object item", () => {
    expect(validHookAsk(["ok"])).toBe(false);
    expect(validHookAsk([null])).toBe(false);
  });

  it("rejects a missing or bad text", () => {
    expect(validHookAsk([{ seconds: 1 }])).toBe(false);
    expect(validHookAsk([{ text: "", seconds: 1 }])).toBe(false);
    expect(validHookAsk([{ text: "   ", seconds: 1 }])).toBe(false);
    expect(validHookAsk([{ text: "x".repeat(1501), seconds: 1 }])).toBe(false);
    expect(validHookAsk([{ text: "x".repeat(1500), seconds: 1 }])).toBe(true);
  });

  it("rejects a bad seconds", () => {
    expect(validHookAsk([{ text: "ok", seconds: "8" }])).toBe(false);
    expect(validHookAsk([{ text: "ok", seconds: NaN }])).toBe(false);
    expect(validHookAsk([{ text: "ok", seconds: Infinity }])).toBe(false);
    expect(validHookAsk([{ text: "ok", seconds: -1 }])).toBe(false);
    expect(validHookAsk([{ text: "ok", seconds: 121 }])).toBe(false);
  });
});

describe("hookMessages", () => {
  it("numbers the moments with their laugh seconds", () => {
    const msgs = hookMessages([
      { text: "  first text  ", seconds: 8.4 },
      { text: "second text", seconds: 3 },
    ]);
    expect(msgs).toHaveLength(2);
    expect(msgs[0].role).toBe("system");
    expect(msgs[1].role).toBe("user");
    expect(msgs[1].content).toBe("Moment 1 (laugh 8 s):\nfirst text\n\nMoment 2 (laugh 3 s):\nsecond text");
  });
});

describe("hookFromReply", () => {
  it("handles plain JSON", () => {
    const r = hookFromReply('{"lines":["Line one","Line two"],"open":1,"why":"Biggest laugh"}', 2);
    expect(r).toEqual({ lines: ["Line one", "Line two"], open: 0, why: "Biggest laugh" });
  });

  it("handles JSON inside code fences", () => {
    const r = hookFromReply('```json\n{"lines":["Line one"],"open":1,"why":"Why"}\n```', 1);
    expect(r).toEqual({ lines: ["Line one"], open: 0, why: "Why" });
  });

  it("keeps an apostrophe inside a line", () => {
    const r = hookFromReply('{"lines":["Dad\'s old car"],"open":1,"why":"It\'s funny"}', 1);
    expect(r).not.toBeNull();
    expect(r!.lines[0]).toBe("Dad's old car");
    expect(r!.why).toBe("It's funny");
  });

  it("drops duplicates and keeps at most three lines", () => {
    const r = hookFromReply('{"lines":["A","A","B","C","D"],"open":1,"why":"Why"}', 1);
    expect(r).not.toBeNull();
    expect(r!.lines).toEqual(["A", "B", "C"]);
  });

  it("returns null when open is out of range", () => {
    const r = hookFromReply('{"lines":["A"],"open":5,"why":"Why"}', 2);
    expect(r).not.toBeNull();
    expect(r!.open).toBeNull();
  });

  it("returns null when there are no lines", () => {
    expect(hookFromReply('{"lines":[],"open":1,"why":"Why"}', 1)).toBeNull();
    expect(hookFromReply('{"lines":["", "   "],"open":1,"why":"Why"}', 1)).toBeNull();
  });

  it("returns null for garbage", () => {
    expect(hookFromReply("not json at all", 1)).toBeNull();
    expect(hookFromReply(123, 1)).toBeNull();
  });
});

// @vitest-environment node
import { describe, it, expect } from "vitest";
import { fixCheckMessages, parseFixCheck, applyFixCheck } from "../../desktop/lib/fixCheck.mjs";

describe("fixCheckMessages", () => {
  it("builds two messages with correct structure", () => {
    const facts = "test facts";
    const fixes = ["fix 1", "fix 2"];
    const messages = fixCheckMessages(facts, fixes);
    expect(messages).toHaveLength(2);
    expect(messages[0].role).toBe("system");
    expect(messages[1].role).toBe("user");
    
    const content = messages[1].content as unknown[];
    expect(content).toHaveLength(1);
    expect((content[0] as { type: string }).type).toBe("text");
    const text = (content[0] as { text: string }).text;
    expect(text).toContain("Facts about the video:");
    expect(text).toContain(facts);
    expect(text).toContain("Fixes to check:");
    expect(text).toContain("1. fix 1");
    expect(text).toContain("2. fix 2");
  });

  it("system message mentions JSON", () => {
    const messages = fixCheckMessages("f", ["x"]);
    const system = messages[0].content as string;
    expect(system).toContain("JSON");
  });
});

describe("parseFixCheck", () => {
  it("parses a clean reply", () => {
    const reply = '{"checks":[{"n":1,"needed":true,"why":"fact 1"},{"n":2,"needed":false,"why":"fact 2"}]}';
    const result = parseFixCheck(reply, 2);
    expect(result).not.toBeNull();
    expect(result).toHaveLength(2);
    expect(result![0]).toEqual({ needed: true, why: "fact 1" });
    expect(result![1]).toEqual({ needed: false, why: "fact 2" });
  });

  it("parses a fenced reply", () => {
    const reply = '```json\n{"checks":[{"n":1,"needed":true,"why":"w"}]}\n```';
    const result = parseFixCheck(reply, 1);
    expect(result).not.toBeNull();
    expect(result![0].needed).toBe(true);
  });

  it("parses a reply with text before and after", () => {
    const reply = 'Here is the result: {"checks":[{"n":1,"needed":false,"why":"w"}]} done.';
    const result = parseFixCheck(reply, 1);
    expect(result).not.toBeNull();
    expect(result![0].needed).toBe(false);
  });

  it("matches entries by n even if out of order", () => {
    const reply = '{"checks":[{"n":2,"needed":false,"why":"w2"},{"n":1,"needed":true,"why":"w1"}]}';
    const result = parseFixCheck(reply, 2);
    expect(result).not.toBeNull();
    expect(result![0].why).toBe("w1");
    expect(result![1].why).toBe("w2");
  });

  it("returns null for a missing entry", () => {
    const reply = '{"checks":[{"n":1,"needed":true,"why":"w"}]}';
    const result = parseFixCheck(reply, 2);
    expect(result).toBeNull();
  });

  it("returns null for a non-boolean needed", () => {
    const reply = '{"checks":[{"n":1,"needed":"yes","why":"w"}]}';
    const result = parseFixCheck(reply, 1);
    expect(result).toBeNull();
  });

  it("returns null for garbage", () => {
    expect(parseFixCheck("hello", 1)).toBeNull();
    expect(parseFixCheck("{}", 1)).toBeNull();
    expect(parseFixCheck('{"checks":[]}', 1)).toBeNull();
  });

  it("returns [] for count 0", () => {
    const reply = '{"checks":[]}';
    const result = parseFixCheck(reply, 0);
    expect(result).toEqual([]);
  });

  it("caps why at 160 characters", () => {
    const longWhy = "a".repeat(200);
    const reply = `{"checks":[{"n":1,"needed":true,"why":"${longWhy}"}]}`;
    const result = parseFixCheck(reply, 1);
    expect(result).not.toBeNull();
    expect(result![0].why).toHaveLength(160);
  });
});

describe("applyFixCheck", () => {
  it("keeps everything on null checks", () => {
    const fixes = ["a", "b"];
    const result = applyFixCheck(fixes, null);
    expect(result.kept).toEqual(["a", "b"]);
    expect(result.dropped).toEqual([]);
  });

  it("drops only needed:false with a why", () => {
    const fixes = ["a", "b", "c"];
    const checks = [
      { needed: true, why: "w1" },
      { needed: false, why: "w2" },
      { needed: true, why: "w3" },
    ];
    const result = applyFixCheck(fixes, checks);
    expect(result.kept).toEqual(["a", "c"]);
    expect(result.dropped).toEqual([{ fix: "b", why: "w2" }]);
  });

  it("keeps needed:false with empty why", () => {
    const fixes = ["a"];
    const checks = [{ needed: false, why: "" }];
    const result = applyFixCheck(fixes, checks);
    expect(result.kept).toEqual(["a"]);
    expect(result.dropped).toEqual([]);
  });

  it("keeps order", () => {
    const fixes = ["1", "2", "3", "4"];
    const checks = [
      { needed: false, why: "w" },
      { needed: true, why: "w" },
      { needed: false, why: "w" },
      { needed: true, why: "w" },
    ];
    const result = applyFixCheck(fixes, checks);
    expect(result.kept).toEqual(["2", "4"]);
    expect(result.dropped).toEqual([
      { fix: "1", why: "w" },
      { fix: "3", why: "w" },
    ]);
  });

  it("does not drop when lengths differ", () => {
    const fixes = ["a", "b"];
    const checks = [{ needed: false, why: "w" }];
    const result = applyFixCheck(fixes, checks);
    expect(result.kept).toEqual(["a", "b"]);
    expect(result.dropped).toEqual([]);
  });
});

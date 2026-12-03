import { describe, it, expect } from "vitest";
import { splitSchedule } from "@/lib/chat/splitSchedule";

describe("splitSchedule", () => {
  it("removes a block in the middle of other text", () => {
    const reply = "Before.\n```schedule\n{\"a\":1}\n```\nAfter.";
    const r = splitSchedule(reply);
    expect(r.text.startsWith("Before.")).toBe(true);
    expect(r.text.endsWith("After.")).toBe(true);
    expect(r.text).not.toContain("```");
  });

  it("parses a valid object", () => {
    const r = splitSchedule("```schedule\n{\"a\":1}\n```");
    expect(r.raw).toEqual({ a: 1 });
    expect(r.broken).toBe(false);
  });

  it("marks invalid JSON as broken", () => {
    const r = splitSchedule("```schedule\nnot json\n```");
    expect(r.raw).toBeNull();
    expect(r.broken).toBe(true);
  });

  it("marks an array as broken", () => {
    const r = splitSchedule("```schedule\n[1,2]\n```");
    expect(r.raw).toBeNull();
    expect(r.broken).toBe(true);
  });

  it("marks an unfinished block as broken and removes it", () => {
    const r = splitSchedule("Hi.\n```schedule\n{\"a\":");
    expect(r.raw).toBeNull();
    expect(r.broken).toBe(true);
    expect(r.text).toBe("Hi.");
  });

  it("leaves a changes block alone", () => {
    const reply = "```changes\n[{\"type\":\"x\"}]\n```";
    const r = splitSchedule(reply);
    expect(r.text).toBe(reply);
    expect(r.raw).toBeNull();
    expect(r.broken).toBe(false);
  });
});


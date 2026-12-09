import { describe, it, expect } from "vitest";
import { needsRetry, retryHint, retryHelped } from "../lib/chat/retryRefused";

describe("needsRetry", () => {
  it("true for no changes + one refusal from Mac Studio", () => {
    expect(needsRetry({ changes: [], refused: ["Unknown text reference."] }, "Mac Studio")).toBe(true);
  });

  it("false when there is a change", () => {
    expect(needsRetry({ changes: [{ type: "music_volume" }], refused: ["Unknown text reference."] }, "Mac Studio")).toBe(false);
  });

  it("false when nothing refused", () => {
    expect(needsRetry({ changes: [], refused: [] }, "Mac Studio")).toBe(false);
  });

  it("false when by is DeepSeek", () => {
    expect(needsRetry({ changes: [], refused: ["Unknown text reference."] }, "DeepSeek")).toBe(false);
  });

  it("false when by is ' deepseek '", () => {
    expect(needsRetry({ changes: [], refused: ["Unknown text reference."] }, " deepseek ")).toBe(false);
  });

  it("true for by empty string", () => {
    expect(needsRetry({ changes: [], refused: ["Unknown text reference."] }, "")).toBe(true);
  });
});

describe("retryHint", () => {
  it("contains the reason", () => {
    const hint = retryHint(["Unknown text reference."]);
    expect(hint).toContain("Unknown text reference.");
  });

  it("de-duplicates two equal reasons", () => {
    const hint = retryHint(["Unknown text reference.", "Unknown text reference."]);
    const count = (hint.match(/Unknown text reference\./g) || []).length;
    expect(count).toBe(1);
  });

  it("joins two different reasons with '; '", () => {
    const hint = retryHint(["Reason A", "Reason B"]);
    expect(hint).toContain("Reason A; Reason B");
  });

  it("stays at or under 500 characters for 50 long reasons and ends with the final sentence", () => {
    const longReason = "x".repeat(50);
    const reasons = Array.from({ length: 50 }, (_, i) => `${longReason} ${i}`);
    const hint = retryHint(reasons);
    expect(hint.length).toBeLessThanOrEqual(500);
    expect(hint.endsWith("Answer again with changes the app can make.")).toBe(true);
  });
});

describe("retryHelped", () => {
  it("true when second plan has at least one change", () => {
    expect(retryHelped({ changes: [{ type: "music_volume" }] })).toBe(true);
  });

  it("false when second plan has no changes", () => {
    expect(retryHelped({ changes: [] })).toBe(false);
  });
});


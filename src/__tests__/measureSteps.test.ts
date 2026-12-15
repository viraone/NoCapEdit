import { describe, it, expect } from "vitest";
import { stepKeys, stepAt, measureSteps, passLine } from "@/lib/coach/measureSteps";

describe("stepKeys", () => {
  it("returns 5 keys for tiktok", () => {
    expect(stepKeys(true)).toEqual(["opening", "watch", "listen", "about", "ai"]);
  });
  it("returns 2 keys for not tiktok", () => {
    expect(stepKeys(false)).toEqual(["opening", "ai"]);
  });
});

describe("stepAt", () => {
  it("returns 0 for measuring with null watchStep (tiktok)", () => {
    expect(stepAt({ status: "measuring", watchStep: null, tiktok: true })).toBe(0);
  });
  it("returns 2 for measuring with Listening watchStep (tiktok)", () => {
    expect(stepAt({ status: "measuring", watchStep: "Listening to what is said\u2026", tiktok: true })).toBe(2);
  });
  it("returns 0 for measuring with Listening watchStep (not tiktok)", () => {
    expect(stepAt({ status: "measuring", watchStep: "Listening to what is said\u2026", tiktok: false })).toBe(0);
  });
  it("returns 4 for asking (tiktok)", () => {
    expect(stepAt({ status: "asking", watchStep: null, tiktok: true })).toBe(4);
  });
  it("returns 1 for asking (not tiktok)", () => {
    expect(stepAt({ status: "asking", watchStep: null, tiktok: false })).toBe(1);
  });
  it("returns 5 for done (tiktok)", () => {
    expect(stepAt({ status: "done", watchStep: null, tiktok: true })).toBe(5);
  });
  it("returns -1 for error (tiktok)", () => {
    expect(stepAt({ status: "error", watchStep: null, tiktok: true })).toBe(-1);
  });
  it("returns 3 for measuring with Looking closer watchStep (tiktok)", () => {
    expect(stepAt({ status: "measuring", watchStep: "Looking closer at the pictures\u2026", tiktok: true })).toBe(3);
  });
});

describe("measureSteps", () => {
  it("handles tiktok reached 2, hasAi false", () => {
    const rows = measureSteps({ tiktok: true, reached: 2, ai: "Mac Studio", hasAi: false });
    expect(rows.map(r => r.state)).toEqual(["done", "done", "now", "todo", "todo"]);
    expect(rows[2].label).toBe("Listening to what is said\u2026");
    expect(rows[4].label).toBe("Mac Studio looks at the opening");
  });

  it("handles not tiktok reached 2, hasAi true", () => {
    const rows = measureSteps({ tiktok: false, reached: 2, ai: "DeepSeek", hasAi: true });
    expect(rows).toEqual([
      { key: "opening", label: "Measured the opening", state: "done" },
      { key: "ai", label: "DeepSeek looked at the opening", state: "done" },
    ]);
  });

  it("handles not tiktok reached 2, hasAi false", () => {
    const rows = measureSteps({ tiktok: false, reached: 2, ai: "DeepSeek", hasAi: false });
    expect(rows[1]).toEqual({ key: "ai", label: "No answer from DeepSeek", state: "skipped" });
  });

  it("handles reached -1 (all todo)", () => {
    const rows = measureSteps({ tiktok: true, reached: -1, ai: "Mac Studio", hasAi: true });
    expect(rows.map(r => r.state)).toEqual(["todo", "todo", "todo", "todo", "todo"]);
  });

  it("handles ai empty string", () => {
    const rows = measureSteps({ tiktok: true, reached: 0, ai: "", hasAi: true });
    // reached 0 means opening is "now", others "todo"
    // ai is index 4, so it is "todo"
    expect(rows[4].label).toBe("The AI looks at the opening");
  });
});

describe("passLine", () => {
  it("formats 2 of 5", () => {
    expect(passLine(2, 3)).toBe("2 of 5 checks pass");
  });
  it("formats 1 of 1", () => {
    expect(passLine(1, 0)).toBe("1 of 1 checks pass");
  });
  it("formats 0 of 0", () => {
    expect(passLine(0, 0)).toBe("");
  });
});

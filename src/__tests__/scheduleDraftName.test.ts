import { describe, expect, it } from "vitest";
import { draftName } from "../../desktop/lib/schedule.mjs";

describe("draftName", () => {
  it("keeps an ordinary project name", () => {
    expect(draftName("12-04-2026")).toBe("12-04-2026");
  });

  it("takes out slashes and control characters", () => {
    expect(draftName("../a\\b\nc")).toBe(".. a b c");
  });

  it("is cut to 100 characters", () => {
    expect(draftName("x".repeat(300))).toHaveLength(100);
  });

  it("falls back when there is nothing to show", () => {
    expect(draftName("  ")).toBe("This project");
    expect(draftName(null)).toBe("This project");
  });
});

import { describe, it, expect } from "vitest";
import { replyChips, buildReplyText } from "@/lib/coach/replyAbout";

describe("replyChips", () => {
  it("gives seconds, intro and skip chips", () => {
    expect(replyChips("Cut the start so the video begins at 11.6 s.")).toEqual([
      "Why 11.6 s?",
      "Keep my intro",
      "Cut less",
      "Skip this one",
    ]);
  });

  it("gives only skip for unrelated fix", () => {
    expect(replyChips("Add captions to the hook.")).toEqual(["Skip this one"]);
  });

  it("gives Why 8 s? for begins at 8 s", () => {
    expect(replyChips("begins at 8 s")).toContain("Why 8 s?");
  });
});

describe("buildReplyText", () => {
  it("builds text with a normal reply", () => {
    expect(buildReplyText("Cut the start", "Why 11.6 s?")).toBe(
      'About this suggestion: "Cut the start"\nWhy 11.6 s?',
    );
  });

  it("returns empty for spaces-only reply", () => {
    expect(buildReplyText("Cut the start", "   ")).toBe("");
  });

  it("trims surrounding spaces", () => {
    expect(buildReplyText("Cut the start", "  hi  ")).toBe(
      'About this suggestion: "Cut the start"\nhi',
    );
  });

  it("cuts a 600 character reply to 500", () => {
    const long = "a".repeat(600);
    const result = buildReplyText("Cut the start", long);
    const replyPart = result.split("\n")[1];
    expect(replyPart.length).toBe(500);
  });
});

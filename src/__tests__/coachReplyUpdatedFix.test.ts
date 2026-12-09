import { describe, it, expect } from "vitest";
import { updatedFix } from "@/lib/coach/updatedFix";
import type { ReplyItem } from "@/lib/coach/replyThread";

describe("updatedFix", () => {
  const fix = "Cut the start so the video begins at 11.6 s.";

  it("updates the start figure when startAt differs", () => {
    const items: ReplyItem[] = [
      { id: 1, you: "Why?", ai: "Start here.", startAt: 8.2, answerId: null },
    ];
    expect(updatedFix(fix, items)).toBe("Cut the start so the video begins at 8.2 s.");
  });

  it("returns null when startAt matches the fix figure", () => {
    const items: ReplyItem[] = [
      { id: 1, you: "Why?", ai: "Start here.", startAt: 11.6, answerId: null },
    ];
    expect(updatedFix(fix, items)).toBeNull();
  });

  it("uses the last non-null startAt", () => {
    const items: ReplyItem[] = [
      { id: 1, you: "Why?", ai: "Start here.", startAt: 8.2, answerId: null },
      { id: 2, you: "How?", ai: null, startAt: null, answerId: null },
    ];
    expect(updatedFix(fix, items)).toBe("Cut the start so the video begins at 8.2 s.");
  });

  it("uses the last item's startAt when both are non-null", () => {
    const items: ReplyItem[] = [
      { id: 1, you: "Why?", ai: "Start here.", startAt: 5, answerId: null },
      { id: 2, you: "How?", ai: "Start here.", startAt: 8.2, answerId: null },
    ];
    expect(updatedFix(fix, items)).toBe("Cut the start so the video begins at 8.2 s.");
  });

  it("returns null for empty items", () => {
    expect(updatedFix(fix, [])).toBeNull();
  });

  it("returns null when all items have null startAt", () => {
    const items: ReplyItem[] = [
      { id: 1, you: "Why?", ai: "Start here.", startAt: null, answerId: null },
      { id: 2, you: "How?", ai: null, startAt: null, answerId: null },
    ];
    expect(updatedFix(fix, items)).toBeNull();
  });

  it("formats integer startAt without decimals", () => {
    const items: ReplyItem[] = [
      { id: 1, you: "Why?", ai: "Start here.", startAt: 8, answerId: null },
    ];
    expect(updatedFix(fix, items)).toBe("Cut the start so the video begins at 8 s.");
  });

  it("rounds startAt to one decimal place", () => {
    const items: ReplyItem[] = [
      { id: 1, you: "Why?", ai: "Start here.", startAt: 8.04, answerId: null },
    ];
    expect(updatedFix(fix, items)).toBe("Cut the start so the video begins at 8 s.");
  });

  it("returns null for a non-start-trim fix", () => {
    const items: ReplyItem[] = [
      { id: 1, you: "Why?", ai: "Start here.", startAt: 8.2, answerId: null },
    ];
    expect(updatedFix("Add captions at 3 s.", items)).toBeNull();
  });

  it("returns null when fix has no seconds figure", () => {
    const items: ReplyItem[] = [
      { id: 1, you: "Why?", ai: "Start here.", startAt: 8.2, answerId: null },
    ];
    expect(updatedFix("Trim the start.", items)).toBeNull();
  });
});

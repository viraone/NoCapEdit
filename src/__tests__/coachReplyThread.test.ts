import { describe, it, expect } from "vitest";
import { replyThread } from "@/lib/coach/replyThread";
import type { ThreadTurn } from "@/lib/coach/replyThread";

describe("replyThread", () => {
  it("extracts a reply and its answer", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut the start"\nWhy 11.6 s?' },
      { id: 2, role: "ai", text: "Because the dead air ends there." },
    ];
    expect(replyThread(thread, "Cut the start")).toEqual([
      { id: 1, you: "Why 11.6 s?", ai: "Because the dead air ends there." },
    ]);
  });

  it("returns empty for a different fix", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut the start"\nWhy 11.6 s?' },
      { id: 2, role: "ai", text: "Because the dead air ends there." },
    ];
    expect(replyThread(thread, "Add captions")).toEqual([]);
  });

  it("returns null ai for a trailing you turn", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut the start"\nWhy 11.6 s?' },
    ];
    expect(replyThread(thread, "Cut the start")).toEqual([
      { id: 1, you: "Why 11.6 s?", ai: null },
    ]);
  });

  it("extracts two replies to the same fix", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut the start"\nWhy 11.6 s?' },
      { id: 2, role: "ai", text: "Because the dead air ends there." },
      { id: 3, role: "you", text: 'About this suggestion: "Cut the start"\nHow much?' },
      { id: 4, role: "ai", text: "About 2 seconds." },
    ];
    expect(replyThread(thread, "Cut the start")).toEqual([
      { id: 1, you: "Why 11.6 s?", ai: "Because the dead air ends there." },
      { id: 3, you: "How much?", ai: "About 2 seconds." },
    ]);
  });

  it("returns null ai when a you turn is followed by another you turn", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut the start"\nWhy 11.6 s?' },
      { id: 2, role: "you", text: 'About this suggestion: "Cut the start"\nHow much?' },
    ];
    expect(replyThread(thread, "Cut the start")).toEqual([
      { id: 1, you: "Why 11.6 s?", ai: null },
      { id: 2, you: "How much?", ai: null },
    ]);
  });

  it("handles a fix containing regex special characters", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut (start)."\nWhy?' },
      { id: 2, role: "ai", text: "Because." },
    ];
    expect(replyThread(thread, "Cut (start).")).toEqual([
      { id: 1, you: "Why?", ai: "Because." },
    ]);
  });

  it("ignores ordinary chat turns in between", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: "Hello" },
      { id: 2, role: "ai", text: "Hi there" },
      { id: 3, role: "you", text: 'About this suggestion: "Cut the start"\nWhy 11.6 s?' },
      { id: 4, role: "ai", text: "Because the dead air ends there." },
    ];
    expect(replyThread(thread, "Cut the start")).toEqual([
      { id: 3, you: "Why 11.6 s?", ai: "Because the dead air ends there." },
    ]);
  });
});

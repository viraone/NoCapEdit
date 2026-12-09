import { describe, it, expect } from "vitest";
import { replyThread, isReplyPrompt, withoutReplies, endsWithReply } from "@/lib/coach/replyThread";
import type { ThreadTurn } from "@/lib/coach/replyThread";

describe("replyThread", () => {
  it("extracts a reply and its answer", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut the start"\nWhy 11.6 s?' },
      { id: 2, role: "ai", text: "Because the dead air ends there." },
    ];
    expect(replyThread(thread, "Cut the start")).toEqual([
      { id: 1, you: "Why 11.6 s?", ai: "Because the dead air ends there.", startAt: null, answerId: 2 },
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
      { id: 1, you: "Why 11.6 s?", ai: null, startAt: null, answerId: null },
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
      { id: 1, you: "Why 11.6 s?", ai: "Because the dead air ends there.", startAt: null, answerId: 2 },
      { id: 3, you: "How much?", ai: "About 2 seconds.", startAt: null, answerId: 4 },
    ]);
  });

  it("returns null ai when a you turn is followed by another you turn", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut the start"\nWhy 11.6 s?' },
      { id: 2, role: "you", text: 'About this suggestion: "Cut the start"\nHow much?' },
    ];
    expect(replyThread(thread, "Cut the start")).toEqual([
      { id: 1, you: "Why 11.6 s?", ai: null, startAt: null, answerId: null },
      { id: 2, you: "How much?", ai: null, startAt: null, answerId: null },
    ]);
  });

  it("handles a fix containing regex special characters", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut (start)."\nWhy?' },
      { id: 2, role: "ai", text: "Because." },
    ];
    expect(replyThread(thread, "Cut (start).")).toEqual([
      { id: 1, you: "Why?", ai: "Because.", startAt: null, answerId: 2 },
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
      { id: 3, you: "Why 11.6 s?", ai: "Because the dead air ends there.", startAt: null, answerId: 4 },
    ]);
  });

  it("extracts startAt from a cut_start proposal", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut the start"\nWhy 11.6 s?' },
      {
        id: 2,
        role: "ai",
        text: "Start here.",
        proposal: { changes: [{ type: "cut_start", seconds: 8.2 }] },
      },
    ];
    expect(replyThread(thread, "Cut the start")).toEqual([
      { id: 1, you: "Why 11.6 s?", ai: "Start here.", startAt: 8.2, answerId: 2 },
    ]);
  });

  it("uses the last cut_start change", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut the start"\nWhy 11.6 s?' },
      {
        id: 2,
        role: "ai",
        text: "Start here.",
        proposal: {
          changes: [
            { type: "cut_start", seconds: 5 },
            { type: "cut_start", seconds: 8.2 },
          ],
        },
      },
    ];
    expect(replyThread(thread, "Cut the start")).toEqual([
      { id: 1, you: "Why 11.6 s?", ai: "Start here.", startAt: 8.2, answerId: 2 },
    ]);
  });

  it("returns null startAt when proposal has no cut_start", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut the start"\nWhy 11.6 s?' },
      {
        id: 2,
        role: "ai",
        text: "Trim it.",
        proposal: { changes: [{ type: "trim_piece" }] },
      },
    ];
    expect(replyThread(thread, "Cut the start")).toEqual([
      { id: 1, you: "Why 11.6 s?", ai: "Trim it.", startAt: null, answerId: 2 },
    ]);
  });

  it("returns null startAt for invalid cut_start seconds", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut the start"\nWhy 11.6 s?' },
      {
        id: 2,
        role: "ai",
        text: "Start here.",
        proposal: { changes: [{ type: "cut_start", seconds: NaN }] },
      },
      { id: 3, role: "you", text: 'About this suggestion: "Cut the start"\nHow much?' },
      {
        id: 4,
        role: "ai",
        text: "Start here.",
        proposal: { changes: [{ type: "cut_start", seconds: -1 }] },
      },
    ];
    expect(replyThread(thread, "Cut the start")).toEqual([
      { id: 1, you: "Why 11.6 s?", ai: "Start here.", startAt: null, answerId: 2 },
      { id: 3, you: "How much?", ai: "Start here.", startAt: null, answerId: 4 },
    ]);
  });

  it("returns null startAt when there is no answer turn", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut the start"\nWhy 11.6 s?' },
    ];
    expect(replyThread(thread, "Cut the start")).toEqual([
      { id: 1, you: "Why 11.6 s?", ai: null, startAt: null, answerId: null },
    ]);
  });
});

describe("isReplyPrompt", () => {
  it("true for a reply prompt", () => {
    expect(isReplyPrompt('About this suggestion: "Cut the start"\nWhy?')).toBe(true);
  });

  it("false for the prefix alone", () => {
    expect(isReplyPrompt("About this suggestion")).toBe(false);
  });

  it("false for ordinary text", () => {
    expect(isReplyPrompt("Hello there")).toBe(false);
  });
});

describe("withoutReplies", () => {
  it("drops a reply prompt and its answer", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: "Hello" },
      { id: 2, role: "ai", text: "Hi" },
      { id: 3, role: "you", text: 'About this suggestion: "Cut the start"\nWhy?' },
      { id: 4, role: "ai", text: "Because." },
      { id: 5, role: "you", text: "Thanks" },
    ];
    expect(withoutReplies(thread).map((t) => t.id)).toEqual([1, 2, 5]);
  });

  it("keeps a reply whose answer has a schedule", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: "Hello" },
      { id: 2, role: "you", text: 'About this suggestion: "Cut the start"\nWhy?' },
      { id: 3, role: "ai", text: "Because.", schedule: {} },
    ];
    expect(withoutReplies(thread).map((t) => t.id)).toEqual([1, 2, 3]);
  });

  it("keeps a reply whose answer has a schedule and does not skip the next turn", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: "Hello" },
      { id: 2, role: "you", text: 'About this suggestion: "Cut the start"\nWhy?' },
      { id: 3, role: "ai", text: "Because.", schedule: {} },
      { id: 4, role: "you", text: "Thanks" },
    ];
    expect(withoutReplies(thread).map((t) => t.id)).toEqual([1, 2, 3, 4]);
  });

  it("drops a trailing reply prompt with no answer", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: "Hello" },
      { id: 2, role: "you", text: 'About this suggestion: "Cut the start"\nWhy?' },
    ];
    expect(withoutReplies(thread).map((t) => t.id)).toEqual([1]);
  });

  it("drops only the prompt when followed by another you turn", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut the start"\nWhy?' },
      { id: 2, role: "you", text: "Thanks" },
    ];
    expect(withoutReplies(thread).map((t) => t.id)).toEqual([2]);
  });

  it("does not mutate the input array", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: "Hello" },
      { id: 2, role: "you", text: 'About this suggestion: "Cut the start"\nWhy?' },
    ];
    const copy = [...thread];
    withoutReplies(thread);
    expect(thread).toEqual(copy);
  });
});

describe("endsWithReply", () => {
  it("true when the last you turn is a reply prompt", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: "Hello" },
      { id: 2, role: "ai", text: "Hi" },
      { id: 3, role: "you", text: 'About this suggestion: "Cut the start"\nWhy?' },
    ];
    expect(endsWithReply(thread)).toBe(true);
  });

  it("false when the last you turn is ordinary", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut the start"\nWhy?' },
      { id: 2, role: "you", text: "Thanks" },
    ];
    expect(endsWithReply(thread)).toBe(false);
  });

  it("false when there is no you turn", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "ai", text: "Hi" },
    ];
    expect(endsWithReply(thread)).toBe(false);
  });
});

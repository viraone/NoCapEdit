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
      { id: 1, you: "Why 11.6 s?", ai: "Because the dead air ends there.", startAt: null },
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
      { id: 1, you: "Why 11.6 s?", ai: null, startAt: null },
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
      { id: 1, you: "Why 11.6 s?", ai: "Because the dead air ends there.", startAt: null },
      { id: 3, you: "How much?", ai: "About 2 seconds.", startAt: null },
    ]);
  });

  it("returns null ai when a you turn is followed by another you turn", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut the start"\nWhy 11.6 s?' },
      { id: 2, role: "you", text: 'About this suggestion: "Cut the start"\nHow much?' },
    ];
    expect(replyThread(thread, "Cut the start")).toEqual([
      { id: 1, you: "Why 11.6 s?", ai: null, startAt: null },
      { id: 2, you: "How much?", ai: null, startAt: null },
    ]);
  });

  it("handles a fix containing regex special characters", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut (start)."\nWhy?' },
      { id: 2, role: "ai", text: "Because." },
    ];
    expect(replyThread(thread, "Cut (start).")).toEqual([
      { id: 1, you: "Why?", ai: "Because.", startAt: null },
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
      { id: 3, you: "Why 11.6 s?", ai: "Because the dead air ends there.", startAt: null },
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
      { id: 1, you: "Why 11.6 s?", ai: "Start here.", startAt: 8.2 },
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
      { id: 1, you: "Why 11.6 s?", ai: "Start here.", startAt: 8.2 },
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
      { id: 1, you: "Why 11.6 s?", ai: "Trim it.", startAt: null },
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
      { id: 1, you: "Why 11.6 s?", ai: "Start here.", startAt: null },
      { id: 3, you: "How much?", ai: "Start here.", startAt: null },
    ]);
  });

  it("returns null startAt when there is no answer turn", () => {
    const thread: ThreadTurn[] = [
      { id: 1, role: "you", text: 'About this suggestion: "Cut the start"\nWhy 11.6 s?' },
    ];
    expect(replyThread(thread, "Cut the start")).toEqual([
      { id: 1, you: "Why 11.6 s?", ai: null, startAt: null },
    ]);
  });
});

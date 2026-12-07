import { describe, expect, it } from "vitest";
import type { ChatMessage } from "@/lib/chat/chatStore";
import type { PlannedChange } from "@/lib/chat/changeTypes";
import { fixPrompt, fixIsDone } from "@/lib/chat/fixDone";

const change: PlannedChange = { type: "cut_start", summary: "Cut the first 0.5 seconds", seconds: 0.5 };

describe("fixPrompt", () => {
  it("builds the prompt", () => {
    expect(fixPrompt("Cut the start")).toBe("Fix this in my video's opening: Cut the start");
  });
});

describe("fixIsDone", () => {
  it("true when applied and print equals after", () => {
    const messages: ChatMessage[] = [
      { id: 1, role: "you", text: fixPrompt("Cut the start") },
      { id: 2, role: "ai", text: "ok", proposal: { changes: [change], refused: [], basis: "b", after: "a" } },
    ];
    expect(fixIsDone(messages, "Cut the start", "a")).toBe(true);
  });

  it("false when applied but currentPrint differs", () => {
    const messages: ChatMessage[] = [
      { id: 1, role: "you", text: fixPrompt("Cut the start") },
      { id: 2, role: "ai", text: "ok", proposal: { changes: [change], refused: [], basis: "b", after: "a" } },
    ];
    expect(fixIsDone(messages, "Cut the start", "other")).toBe(false);
  });

  it("false when proposal has no after yet", () => {
    const messages: ChatMessage[] = [
      { id: 1, role: "you", text: fixPrompt("Cut the start") },
      { id: 2, role: "ai", text: "ok", proposal: { changes: [change], refused: [], basis: "b" } },
    ];
    expect(fixIsDone(messages, "Cut the start", "a")).toBe(false);
  });

  it("false for a different fix text", () => {
    const messages: ChatMessage[] = [
      { id: 1, role: "you", text: fixPrompt("Other fix") },
      { id: 2, role: "ai", text: "ok", proposal: { changes: [change], refused: [], basis: "b", after: "a" } },
    ];
    expect(fixIsDone(messages, "Cut the start", "a")).toBe(false);
  });

  it("false when proposal has empty changes and after set", () => {
    const messages: ChatMessage[] = [
      { id: 1, role: "you", text: fixPrompt("Cut the start") },
      { id: 2, role: "ai", text: "ok", proposal: { changes: [], refused: [], basis: "b", after: "a" } },
    ];
    expect(fixIsDone(messages, "Cut the start", "a")).toBe(false);
  });

  it("false when same prompt sent twice, first applied, latest not applied", () => {
    const messages: ChatMessage[] = [
      { id: 1, role: "you", text: fixPrompt("Cut the start") },
      { id: 2, role: "ai", text: "ok", proposal: { changes: [change], refused: [], basis: "b", after: "a" } },
      { id: 3, role: "you", text: fixPrompt("Cut the start") },
      { id: 4, role: "ai", text: "ok", proposal: { changes: [change], refused: [], basis: "b" } },
    ];
    expect(fixIsDone(messages, "Cut the start", "a")).toBe(false);
  });

  it("true when same prompt twice, first not applied, latest applied", () => {
    const messages: ChatMessage[] = [
      { id: 1, role: "you", text: fixPrompt("Cut the start") },
      { id: 2, role: "ai", text: "ok", proposal: { changes: [change], refused: [], basis: "b" } },
      { id: 3, role: "you", text: fixPrompt("Cut the start") },
      { id: 4, role: "ai", text: "ok", proposal: { changes: [change], refused: [], basis: "b", after: "a" } },
    ];
    expect(fixIsDone(messages, "Cut the start", "a")).toBe(true);
  });
});

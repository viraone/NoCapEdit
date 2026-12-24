import { describe, it, expect } from "vitest";
import { replyCopyText } from "@/lib/chat/replyCopy";
import type { ChatMessage } from "@/lib/chat/chatStore";

describe("replyCopyText", () => {
  it("returns plain text reply", () => {
    const msg: ChatMessage = {
      id: 1,
      role: "ai",
      text: "Hello world",
    };
    expect(replyCopyText(msg)).toBe("Hello world");
  });

  it("removes bold markers", () => {
    const msg: ChatMessage = {
      id: 2,
      role: "ai",
      text: "This is **bold** text",
    };
    expect(replyCopyText(msg)).toBe("This is bold text");
  });

  it("includes numbered plan steps", () => {
    const msg: ChatMessage = {
      id: 3,
      role: "ai",
      text: "Here is the plan",
      proposal: {
        changes: [],
        refused: [],
        basis: "",
        steps: [
          { summary: "Step one", kind: "change", change: { type: "cut_start", summary: "Step one", seconds: 0 }, raw: {} },
          { summary: "Step two", kind: "change", change: { type: "add_title", summary: "Step two", words: "x" }, raw: {} },
        ],
      },
    };
    expect(replyCopyText(msg)).toBe(
      "Here is the plan\n\nEdit plan:\n1. Step one\n2. Step two"
    );
  });

  it("includes suggested changes", () => {
    const msg: ChatMessage = {
      id: 4,
      role: "ai",
      text: "Suggestions",
      proposal: {
        changes: [
          { type: "cut_start", summary: "Change A", seconds: 0 },
          { type: "add_title", summary: "Change B", words: "x" },
        ],
        refused: [],
        basis: "",
      },
    };
    expect(replyCopyText(msg)).toBe(
      "Suggestions\n\nSuggested changes:\n- Change A\n- Change B"
    );
  });

  it("includes could-not-do items", () => {
    const msg: ChatMessage = {
      id: 5,
      role: "ai",
      text: "Plan",
      proposal: {
        changes: [],
        refused: ["Cannot do X"],
        basis: "",
        steps: [
          { summary: "Only step", kind: "change", change: { type: "cut_start", summary: "Only step", seconds: 0 }, raw: {} },
        ],
      },
    };
    expect(replyCopyText(msg)).toBe(
      "Plan\n\nEdit plan:\n1. Only step\n\nCould not do:\n- Cannot do X"
    );
  });

  it("includes missed items", () => {
    const msg: ChatMessage = {
      id: 6,
      role: "ai",
      text: "Plan",
      missed: {
        state: "done",
        items: [
          { asked: "Ask A", why: "Why A" },
          { asked: "Ask B", why: "Why B" },
        ],
      },
    };
    expect(replyCopyText(msg)).toBe(
      "Plan\n\nNot in this plan:\n- Ask A — Why A\n- Ask B — Why B"
    );
  });

  it("includes both refused and missed items", () => {
    const msg: ChatMessage = {
      id: 7,
      role: "ai",
      text: "Plan",
      proposal: {
        changes: [],
        refused: ["Cannot do X"],
        basis: "",
        steps: [
          { summary: "Only step", kind: "change", change: { type: "cut_start", summary: "Only step", seconds: 0 }, raw: {} },
        ],
      },
      missed: {
        state: "done",
        items: [
          { asked: "Ask A", why: "Why A" },
        ],
      },
    };
    expect(replyCopyText(msg)).toBe(
      "Plan\n\nEdit plan:\n1. Only step\n\nCould not do:\n- Cannot do X\n\nNot in this plan:\n- Ask A — Why A"
    );
  });
});

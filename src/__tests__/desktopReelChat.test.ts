import { describe, expect, it } from "vitest";
import { chatMessages, chatReply, spareRequest, validChatAsk } from "../../desktop/lib/reelChat.mjs";

describe("validChatAsk", () => {
  it("accepts a good ask", () => {
    expect(validChatAsk({ facts: "a joke about airplanes", turns: [{ role: "you", text: "what is it about?" }] })).toBe(true);
  });

  it("rejects a non-object", () => {
    expect(validChatAsk(null)).toBe(false);
    expect(validChatAsk("hi")).toBe(false);
    expect(validChatAsk(5)).toBe(false);
  });

  it("rejects empty facts", () => {
    expect(validChatAsk({ facts: "", turns: [{ role: "you", text: "hi" }] })).toBe(false);
    expect(validChatAsk({ facts: "   ", turns: [{ role: "you", text: "hi" }] })).toBe(false);
  });

  it("rejects 20001-char facts", () => {
    expect(validChatAsk({ facts: "x".repeat(20001), turns: [{ role: "you", text: "hi" }] })).toBe(false);
    expect(validChatAsk({ facts: "x".repeat(20000), turns: [{ role: "you", text: "hi" }] })).toBe(true);
  });

  it("rejects an empty turns array", () => {
    expect(validChatAsk({ facts: "facts", turns: [] })).toBe(false);
  });

  it("rejects 41 turns", () => {
    const turns = Array.from({ length: 41 }, () => ({ role: "you", text: "hi" }));
    expect(validChatAsk({ facts: "facts", turns })).toBe(false);
  });

  it("rejects a wrong role", () => {
    expect(validChatAsk({ facts: "facts", turns: [{ role: "system", text: "hi" }] })).toBe(false);
  });

  it("rejects an empty turn text", () => {
    expect(validChatAsk({ facts: "facts", turns: [{ role: "you", text: "   " }] })).toBe(false);
  });

  it("rejects a 8001-char turn text", () => {
    expect(validChatAsk({ facts: "facts", turns: [{ role: "you", text: "x".repeat(8001) }] })).toBe(false);
    expect(validChatAsk({ facts: "facts", turns: [{ role: "you", text: "x".repeat(8000) }] })).toBe(true);
  });

  it("rejects when the last turn is from ai", () => {
    expect(
      validChatAsk({
        facts: "facts",
        turns: [
          { role: "you", text: "hi" },
          { role: "ai", text: "hello" },
        ],
      }),
    ).toBe(false);
  });
});

describe("chatMessages", () => {
  it("puts facts in the system message", () => {
    const msgs = chatMessages({ facts: "a joke about airplanes", turns: [{ role: "you", text: "what is it about?" }] });
    expect(msgs[0].role).toBe("system");
    expect(msgs[0].content).toContain("a joke about airplanes");
    expect(msgs[0].content).toContain("The video:");
  });

  it("includes the write-the-words rules", () => {
    const msgs = chatMessages({ facts: "facts", turns: [{ role: "you", text: "hi" }] });
    expect(msgs[0].content).toContain("ready to paste");
    expect(msgs[0].content).toContain("Never make up");
  });

  it("includes the change-suggestion rules", () => {
    const msgs = chatMessages({ facts: "facts", turns: [{ role: "you", text: "hi" }] });
    expect(msgs[0].content).toContain("remove_piece");
    expect(msgs[0].content).toContain("fix_caption");
    expect(msgs[0].content).toContain("presses Apply");
    expect(msgs[0].content).toContain("add_title");
    expect(msgs[0].content).toContain("cut_start");
    expect(msgs[0].content).toContain("0:29.4 is 29.4 seconds");
    expect(msgs[0].content).toContain("make_captions");
    expect(msgs[0].content).toContain("never invent a quote or joke");
    expect(msgs[0].content).toContain("cut_words");
    expect(msgs[0].content).toContain("cut_fillers");
    expect(msgs[0].content).toContain("tighten_pauses");
    expect(msgs[0].content).toContain("one Undo");
    expect(msgs[0].content).toContain("never paraphrase");
  });

  it("includes the schedule rules", () => {
    const msgs = chatMessages({ facts: "facts", turns: [{ role: "you", text: "hi" }] });
    expect(msgs[0].content).toContain("```schedule");
  });

  it("includes the Now line", () => {
    const msgs = chatMessages({ facts: "facts", turns: [{ role: "you", text: "hi" }] }, new Date(2026, 11, 3, 0, 45));
    expect(msgs[0].content).toContain("Now: Thursday 2026-12-03 00:45");
  });

  it("maps you to user and ai to assistant", () => {
    const msgs = chatMessages({
      facts: "facts",
      turns: [
        { role: "you", text: "hi" },
        { role: "ai", text: "hello" },
        { role: "you", text: "again" },
      ],
    });
    expect(msgs.map((m) => m.role)).toEqual(["system", "user", "assistant", "user"]);
  });

  it("keeps only the last 12 turns", () => {
    const turns = Array.from({ length: 20 }, (_, i) => ({ role: (i % 2 === 0 ? "you" : "ai") as "you" | "ai", text: `t${i}` }));
    const msgs = chatMessages({ facts: "facts", turns });
    // 20 turns -> last 12 kept; the 12th-from-last (index 8) is "you" (even), so none dropped.
    expect(msgs).toHaveLength(13);
    expect(msgs[1].content).toBe("t8");
  });

  it("drops a leading assistant message", () => {
    const turns = Array.from({ length: 13 }, (_, i) => ({ role: (i % 2 === 0 ? "you" : "ai") as "you" | "ai", text: `t${i}` }));
    const msgs = chatMessages({ facts: "facts", turns });
    // last 12 start at index 1 which is "ai" -> dropped, leaving 11 turns.
    expect(msgs).toHaveLength(12);
    expect(msgs[1].role).toBe("user");
    expect(msgs[1].content).toBe("t2");
  });
});

describe("spareRequest", () => {
  it("builds the conversation text", () => {
    const msgs = chatMessages({
      facts: "facts",
      turns: [
        { role: "you", text: "hi" },
        { role: "ai", text: "hello" },
        { role: "you", text: "again" },
      ],
    });
    const req = spareRequest(msgs);
    expect(req.systemInstruction.parts[0].text).toContain("facts");
    expect(req.contents[0].parts[0].text).toBe("Producer: hi\n\nYou: hello\n\nProducer: again");
    expect(req.generationConfig).toEqual({ temperature: 0.7, maxOutputTokens: 1200 });
  });
});

describe("chatReply", () => {
  it("trims surrounding space", () => {
    expect(chatReply("  hello  ")).toBe("hello");
  });

  it("returns null for empty", () => {
    expect(chatReply("   ")).toBeNull();
    expect(chatReply("")).toBeNull();
  });

  it("returns null for a non-string", () => {
    expect(chatReply(null)).toBeNull();
    expect(chatReply(5)).toBeNull();
  });

  it("cuts to 8000 chars", () => {
    expect(chatReply("x".repeat(9000))).toHaveLength(8000);
  });
});

import { describe, expect, it } from "vitest";
import { CHAT_MAX_TOKENS, CUT_NOTE, chatMessages, chatReply, spareRequest, validChatAsk, withHint, NO_CAPTIONS_RULE, LONG_ASK_RULES } from "../../desktop/lib/reelChat.mjs";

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

  it("accepts spare true with a hint", () => {
    expect(validChatAsk({ facts: "facts", turns: [{ role: "you", text: "hi" }], spare: true, hint: "retry" })).toBe(true);
  });

  it("accepts a 600-character hint", () => {
    expect(validChatAsk({ facts: "facts", turns: [{ role: "you", text: "hi" }], hint: "x".repeat(600) })).toBe(true);
  });

  it("rejects a 601-character hint", () => {
    expect(validChatAsk({ facts: "facts", turns: [{ role: "you", text: "hi" }], hint: "x".repeat(601) })).toBe(false);
  });

  it("rejects a non-string hint", () => {
    expect(validChatAsk({ facts: "facts", turns: [{ role: "you", text: "hi" }], hint: 5 })).toBe(false);
  });

  it("rejects a non-boolean spare", () => {
    expect(validChatAsk({ facts: "facts", turns: [{ role: "you", text: "hi" }], spare: "yes" })).toBe(false);
  });
});

describe("withHint", () => {
  it("appends to the last user message in string form", () => {
    const msgs = [
      { role: "system", content: "sys" },
      { role: "user", content: "first" },
      { role: "assistant", content: "hello" },
      { role: "user", content: "second" },
    ];
    const out = withHint(msgs, "retry");
    expect(out[0].content).toBe("sys");
    expect(out[1].content).toBe("first");
    expect(out[2].content).toBe("hello");
    expect(out[3].content).toBe("second\n\nretry");
  });

  it("appends to the last text part in array form", () => {
    const msgs = [
      { role: "system", content: "sys" },
      { role: "user", content: [{ type: "text", text: "a" }, { type: "image", text: "b" }, { type: "text", text: "c" }] },
    ];
    const out = withHint(msgs, "retry");
    const parts = out[1].content as { type: string; text?: string }[];
    expect(parts[0].text).toBe("a");
    expect(parts[1].text).toBe("b");
    expect(parts[2].text).toBe("c\n\nretry");
  });

  it("adds a text part when the array has none", () => {
    const msgs = [
      { role: "system", content: "sys" },
      { role: "user", content: [{ type: "image", text: "b" }] },
    ];
    const out = withHint(msgs, "retry");
    const parts = out[1].content as { type: string; text?: string }[];
    expect(parts).toHaveLength(2);
    expect(parts[1]).toEqual({ type: "text", text: "\n\nretry" });
  });

  it("returns the same array for an empty hint", () => {
    const msgs = [{ role: "user", content: "hi" }];
    expect(withHint(msgs, "")).toBe(msgs);
    expect(withHint(msgs, "   ")).toBe(msgs);
    expect(withHint(msgs, undefined)).toBe(msgs);
  });

  it("does not mutate the original", () => {
    const msgs = [{ role: "user", content: "hi" }];
    withHint(msgs, "retry");
    expect(msgs[0].content).toBe("hi");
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

  it("includes the cut_time rules", () => {
    const msgs = chatMessages({ facts: "facts", turns: [{ role: "you", text: "hi" }] });
    expect(msgs[0].content).toContain("cut_time");
    expect(msgs[0].content).toContain("never say timecodes cannot be used");
  });

  it("includes the cut_time rules in the TikTok prompt", () => {
    const msgs = chatMessages({ facts: "AUDIENCE: TikTok\nfacts", turns: [{ role: "you", text: "hi" }] });
    expect(msgs[0].content).toContain("A TikTok caption is one short line");
    expect(msgs[0].content).toContain("cut_time");
    expect(msgs[0].content).toContain("never say timecodes cannot be used");
  });

  it("says fades are made with join_fade in the standard prompt", () => {
    const msgs = chatMessages({ facts: "facts", turns: [{ role: "you", text: "hi" }] });
    expect(msgs[0].content).toContain("use join_fade");
    expect(msgs[0].content).toContain("export_video");
    expect(msgs[0].content).not.toContain("Fades cannot be applied from chat");
    expect(msgs[0].content).not.toContain("You cannot export");
    expect(msgs[0].content).toContain("Never describe buttons, menus, tools or clicks in the editor that these instructions have not told you about");
  });

  it("says fades are made with join_fade in the TikTok prompt", () => {
    const msgs = chatMessages({ facts: "AUDIENCE: TikTok\nfacts", turns: [{ role: "you", text: "hi" }] });
    expect(msgs[0].content).toContain("use join_fade");
    expect(msgs[0].content).toContain("export_video");
    expect(msgs[0].content).not.toContain("Fades cannot be applied from chat");
    expect(msgs[0].content).not.toContain("You cannot export");
    expect(msgs[0].content).toContain("Never describe buttons, menus, tools or clicks in the editor that these instructions have not told you about");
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

  it("ends the last user message with the hint", () => {
    const msgs = chatMessages({ facts: "facts", turns: [{ role: "you", text: "hi" }], hint: "retry" });
    const last = msgs[msgs.length - 1];
    expect(last.role).toBe("user");
    expect(last.content).toBe("hi\n\nretry");
  });

  it("includes NO_CAPTIONS_RULE and LONG_ASK_RULES in the standard prompt", () => {
    const msgs = chatMessages({ facts: "facts", turns: [{ role: "you", text: "hi" }] });
    expect(msgs[0].content).toContain(NO_CAPTIONS_RULE);
    expect(msgs[0].content).toContain(LONG_ASK_RULES);
  });

  it("includes NO_CAPTIONS_RULE and LONG_ASK_RULES in the TikTok prompt", () => {
    const msgs = chatMessages({ facts: "AUDIENCE: TikTok\nfacts", turns: [{ role: "you", text: "hi" }] });
    expect(msgs[0].content).toContain(NO_CAPTIONS_RULE);
    expect(msgs[0].content).toContain(LONG_ASK_RULES);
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
    expect(req.generationConfig).toEqual({ temperature: 0.7, maxOutputTokens: CHAT_MAX_TOKENS });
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

  it("leaves a closed changes block unchanged", () => {
    const input = 'Here you go.\n\n```changes\n[{"type":"voice_loud"}]\n```';
    expect(chatReply(input, true)).toBe(input);
  });

  it("replaces an unclosed changes block with the cut note", () => {
    const input = 'Here you go.\n\n```changes\n[{"type":"voice_lo';
    expect(chatReply(input, true)).toBe("Here you go.\n\n" + CUT_NOTE);
  });

  it("replaces an unclosed block with the cut note alone when nothing is left", () => {
    const input = '```changes\n[{"type"';
    expect(chatReply(input, false)).toBe(CUT_NOTE);
  });

  it("keeps closed blocks and replaces only the unclosed last one", () => {
    const input = '```changes\n[{"type":"voice_loud"}]\n```\n```changes\n[{"type"';
    const expected = '```changes\n[{"type":"voice_loud"}]\n```\n\n' + CUT_NOTE;
    expect(chatReply(input, false)).toBe(expected);
  });
});

describe("voice_loud in the prompts", () => {
  it("the comedy prompt offers voice_loud", () => {
    const msgs = chatMessages({ facts: "a joke about airplanes", turns: [{ role: "you", text: "the sound is quiet" }] });
    expect(msgs[0].content).toContain('{"type":"voice_loud"}');
    expect(msgs[0].content).toContain("music_volume is only for the music");
  });

  it("the TikTok prompt offers voice_loud", () => {
    const msgs = chatMessages({ facts: "AUDIENCE: TikTok\nfacts", turns: [{ role: "you", text: "the sound is quiet" }] });
    expect(msgs[0].content).toContain('{"type":"voice_loud"}');
    expect(msgs[0].content).toContain("music_volume is only for the music");
  });
});

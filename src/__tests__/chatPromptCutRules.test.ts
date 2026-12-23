import { describe, expect, it } from "vitest";
import { chatMessages, CUT_AND_COVER_RULES, KEEP_PARTS_RULES, LISTED_PARTS_RULES, MEND_RULES } from "../../desktop/lib/reelChat.mjs";

describe("chat prompt cut and cover rules", () => {
  it("includes CUT_AND_COVER_RULES in system content for TikTok facts", () => {
    const facts = "AUDIENCE: TikTok\nLength: 117.5 seconds";
    const messages = chatMessages({
      facts,
      turns: [{ role: "you", text: "cut 30 to 50" }],
    });
    const system = messages[0];
    expect(system.role).toBe("system");
    expect(typeof system.content).toBe("string");
    expect(system.content).toContain(CUT_AND_COVER_RULES);
  });

  it("includes CUT_AND_COVER_RULES in system content for non-TikTok facts", () => {
    const facts = "Length: 117.5 seconds";
    const messages = chatMessages({
      facts,
      turns: [{ role: "you", text: "cut 30 to 50" }],
    });
    const system = messages[0];
    expect(system.role).toBe("system");
    expect(typeof system.content).toBe("string");
    expect(system.content).toContain(CUT_AND_COVER_RULES);
  });

  it("includes LISTED_PARTS_RULES in system content for TikTok facts", () => {
    const facts = "AUDIENCE: TikTok\nLength: 117.5 seconds";
    const messages = chatMessages({
      facts,
      turns: [{ role: "you", text: "keep Hook (0:04–0:12)" }],
    });
    const system = messages[0];
    expect(system.role).toBe("system");
    expect(typeof system.content).toBe("string");
    expect(system.content).toContain(LISTED_PARTS_RULES);
  });

  it("includes LISTED_PARTS_RULES in system content for non-TikTok facts", () => {
    const facts = "Length: 117.5 seconds";
    const messages = chatMessages({
      facts,
      turns: [{ role: "you", text: "keep Hook (0:04–0:12)" }],
    });
    const system = messages[0];
    expect(system.role).toBe("system");
    expect(typeof system.content).toBe("string");
    expect(system.content).toContain(LISTED_PARTS_RULES);
  });

  it("LISTED_PARTS_RULES mentions send ONE keep_time", () => {
    expect(LISTED_PARTS_RULES).toContain("send ONE keep_time");
  });

  it("LISTED_PARTS_RULES mentions no trim_to_words", () => {
    expect(LISTED_PARTS_RULES).toContain("no trim_to_words");
  });

  it("LISTED_PARTS_RULES mentions add_music", () => {
    expect(LISTED_PARTS_RULES).toContain("add_music");
  });

  it("includes MEND_RULES in system content for TikTok facts", () => {
    const facts = "AUDIENCE: TikTok\nLength: 117.5 seconds";
    const messages = chatMessages({
      facts,
      turns: [{ role: "you", text: "start cleanly on a sentence" }],
    });
    const system = messages[0];
    expect(system.role).toBe("system");
    expect(typeof system.content).toBe("string");
    expect(system.content).toContain(MEND_RULES);
  });

  it("includes MEND_RULES in system content for non-TikTok facts", () => {
    const facts = "Length: 117.5 seconds";
    const messages = chatMessages({
      facts,
      turns: [{ role: "you", text: "start cleanly on a sentence" }],
    });
    const system = messages[0];
    expect(system.role).toBe("system");
    expect(typeof system.content).toBe("string");
    expect(system.content).toContain(MEND_RULES);
  });

  it("MEND_RULES mentions finish_sentence", () => {
    expect(MEND_RULES).toContain("finish_sentence");
  });

  it("MEND_RULES mentions cut_part", () => {
    expect(MEND_RULES).toContain("cut_part");
  });

  it("MEND_RULES mentions frame_fit", () => {
    expect(MEND_RULES).toContain("frame_fit");
  });

  it("KEEP_PARTS_RULES is a string containing key phrases", () => {
    expect(typeof KEEP_PARTS_RULES).toBe("string");
    expect(KEEP_PARTS_RULES).toContain('"type":"keep_parts"');
    expect(KEEP_PARTS_RULES).toContain("leave_out");
    expect(KEEP_PARTS_RULES).toContain("asked_length");
    expect(KEEP_PARTS_RULES).toContain("never send fit_length");
    expect(KEEP_PARTS_RULES).toContain("keep_time as before");
  });

  it("includes KEEP_PARTS_RULES in system content for TikTok facts", () => {
    const facts = "AUDIENCE: TikTok\nLength: 117.5 seconds";
    const messages = chatMessages({
      facts,
      turns: [{ role: "you", text: "keep the hook and the end logo" }],
    });
    const system = messages[0];
    expect(system.role).toBe("system");
    expect(typeof system.content).toBe("string");
    expect(system.content).toContain(KEEP_PARTS_RULES);
  });

  it("includes KEEP_PARTS_RULES in system content for non-TikTok facts", () => {
    const facts = "Length: 117.5 seconds";
    const messages = chatMessages({
      facts,
      turns: [{ role: "you", text: "keep the hook and the end logo" }],
    });
    const system = messages[0];
    expect(system.role).toBe("system");
    expect(typeof system.content).toBe("string");
    expect(system.content).toContain(KEEP_PARTS_RULES);
  });
});

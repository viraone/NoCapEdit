import { describe, expect, it } from "vitest";
import { coverMessages } from "../../desktop/lib/coverPick.mjs";
import { hookMessages, parseHookReply } from "../../desktop/lib/hookCoach.mjs";
import { packageMessages } from "../../desktop/lib/postPackage.mjs";
import { chatMessages, chatReply } from "../../desktop/lib/reelChat.mjs";
import { TIKTOK_RULES, TIKTOK_ROLE } from "../../desktop/lib/tiktokCoach.mjs";
import { MORE_CHANGES } from "../../desktop/lib/chatAbilities.mjs";

describe("desktop tiktok prompts", () => {
  const tiktokFacts = "AUDIENCE: TikTok\nSome facts";
  const normalFacts = "Some facts";

  it("hookCoach uses tiktok role and rules when facts start with AUDIENCE: TikTok", () => {
    const ask = {
      facts: tiktokFacts,
      measures: "Opening sound: 50%",
      frames: [{ time: 0, jpeg: "data:image/jpeg;base64,AAAA" }],
    };
    const messages = hookMessages(ask);
    const systemText = messages[0].content as string;
    
    expect(systemText).toContain(TIKTOK_RULES);
    
    // The list of changes names a caption look called "comic"; that is not comedy talk.
    const textWithoutRules = systemText.replace(TIKTOK_RULES, "").replace(MORE_CHANGES, "");
    expect(textWithoutRules).not.toMatch(/comedy|comic|joke|laugh show|stand-up|Instagram Reels?/i);
  });

  it("hookCoach does not use tiktok rules when facts do not start with AUDIENCE: TikTok", () => {
    const ask = {
      facts: normalFacts,
      measures: "Opening sound: 50%",
      frames: [{ time: 0, jpeg: "data:image/jpeg;base64,AAAA" }],
    };
    const messages = hookMessages(ask);
    const systemText = messages[0].content as string;
    
    expect(systemText).not.toContain(TIKTOK_RULES);
  });

  it("postPackage uses tiktok role and rules when facts start with AUDIENCE: TikTok", () => {
    const ask = { facts: tiktokFacts };
    const messages = packageMessages(ask);
    const systemText = messages[0].content as string;
    
    expect(systemText).toContain(TIKTOK_RULES);
    
    // The list of changes names a caption look called "comic"; that is not comedy talk.
    const textWithoutRules = systemText.replace(TIKTOK_RULES, "").replace(MORE_CHANGES, "");
    expect(textWithoutRules).not.toMatch(/comedy|comic|joke|laugh show|stand-up|Instagram Reels?/i);
  });

  it("postPackage does not use tiktok rules when facts do not start with AUDIENCE: TikTok", () => {
    const ask = { facts: normalFacts };
    const messages = packageMessages(ask);
    const systemText = messages[0].content as string;
    
    expect(systemText).not.toContain(TIKTOK_RULES);
  });

  it("reelChat uses tiktok role and rules when facts start with AUDIENCE: TikTok", () => {
    const ask = {
      facts: tiktokFacts,
      turns: [{ role: "you" as const, text: "Hello" }],
    };
    const messages = chatMessages(ask);
    const systemText = messages[0].content as string;
    
    expect(systemText).toContain(TIKTOK_ROLE);
    expect(systemText).toContain(TIKTOK_RULES);
    
    // The list of changes names a caption look called "comic"; that is not comedy talk.
    const textWithoutRules = systemText.replace(TIKTOK_RULES, "").replace(MORE_CHANGES, "");
    expect(textWithoutRules).not.toMatch(/comedy|comic|joke|laugh show|stand-up|Instagram Reels?/i);
  });

  it("reelChat does not use tiktok rules when facts do not start with AUDIENCE: TikTok", () => {
    const ask = {
      facts: normalFacts,
      turns: [{ role: "you" as const, text: "Hello" }],
    };
    const messages = chatMessages(ask);
    const systemText = messages[0].content as string;
    
    expect(systemText).not.toContain(TIKTOK_RULES);
  });

  it("chatReply removes schedule and laugh actions for tiktok", () => {
    const reply = "Here is a suggestion.\n```schedule\n{\"at\":\"2026-01-01 12:00\"}\n```\n```changes\n[{\"type\":\"keep_laughs\",\"count\":3},{\"type\":\"caption_size\",\"size\":\"big\"}]\n```";
    const cleaned = chatReply(reply, true);
    expect(cleaned).not.toContain("schedule");
    expect(cleaned).not.toContain("keep_laughs");
    expect(cleaned).toContain("caption_size");
  });

  it("chatReply keeps schedule and laugh actions for non-tiktok", () => {
    const reply = "Here is a suggestion.\n```schedule\n{\"at\":\"2026-01-01 12:00\"}\n```\n```changes\n[{\"type\":\"keep_laughs\",\"count\":3},{\"type\":\"caption_size\",\"size\":\"big\"}]\n```";
    const cleaned = chatReply(reply, false);
    expect(cleaned).toContain("schedule");
    expect(cleaned).toContain("keep_laughs");
    expect(cleaned).toContain("caption_size");
  });

  it("coverPick uses tiktok role and rules when facts start with AUDIENCE: TikTok", () => {
    const ask = {
      facts: tiktokFacts,
      frames: [{ time: 0, jpeg: "data:image/jpeg;base64,AAAA" }],
    };
    const messages = coverMessages(ask);
    const systemText = messages[0].content as string;
    
    expect(systemText).toContain(TIKTOK_ROLE);
    expect(systemText).toContain(TIKTOK_RULES);
    
    // The list of changes names a caption look called "comic"; that is not comedy talk.
    const textWithoutRules = systemText.replace(TIKTOK_RULES, "").replace(MORE_CHANGES, "");
    expect(textWithoutRules).not.toMatch(/comedy|comic|joke|laugh show|stand-up|Instagram Reels?/i);
  });

  it("coverPick does not use tiktok rules when facts do not start with AUDIENCE: TikTok", () => {
    const ask = {
      facts: normalFacts,
      frames: [{ time: 0, jpeg: "data:image/jpeg;base64,AAAA" }],
    };
    const messages = coverMessages(ask);
    const systemText = messages[0].content as string;
    
    expect(systemText).not.toContain(TIKTOK_RULES);
  });

  it("tiktok hook prompt mentions cards", () => {
    const ask = {
      facts: tiktokFacts,
      measures: "Opening sound: 50%",
      frames: [{ time: 0, jpeg: "data:image/jpeg;base64,AAAA" }],
    };
    const messages = hookMessages(ask);
    const systemText = messages[0].content as string;
    expect(systemText).toContain("cards");
  });

  it("non-tiktok hook prompt does not mention cards", () => {
    const ask = {
      facts: normalFacts,
      measures: "Opening sound: 50%",
      frames: [{ time: 0, jpeg: "data:image/jpeg;base64,AAAA" }],
    };
    const messages = hookMessages(ask);
    const systemText = messages[0].content as string;
    expect(systemText).not.toContain("cards");
  });

  it("tiktok hook prompt mentions cutoff and covered", () => {
    const ask = {
      facts: tiktokFacts,
      measures: "Opening sound: 50%",
      frames: [{ time: 0, jpeg: "data:image/jpeg;base64,AAAA" }],
    };
    const messages = hookMessages(ask);
    const systemText = messages[0].content as string;
    expect(systemText).toContain("cutoff");
    expect(systemText).toContain("covered");
  });

  it("non-tiktok hook prompt does not mention cutoff or covered", () => {
    const ask = {
      facts: normalFacts,
      measures: "Opening sound: 50%",
      frames: [{ time: 0, jpeg: "data:image/jpeg;base64,AAAA" }],
    };
    const messages = hookMessages(ask);
    const systemText = messages[0].content as string;
    expect(systemText).not.toContain("cutoff");
    expect(systemText).not.toContain("covered");
  });

  it("parseHookReply keeps valid cards and drops invalid ones", () => {
    const reply = JSON.stringify({
      faces: [],
      sees: "test",
      why: "test why",
      fixes: [],
      banners: [],
      cards: [0.5, 1, "x", -1],
    });
    const parsed = parseHookReply(reply);
    expect(parsed).not.toBeNull();
    expect(parsed?.cards).toEqual([0.5, 1]);
  });

  it("parseHookReply omits cards key when absent", () => {
    const reply = JSON.stringify({
      faces: [],
      sees: "test",
      why: "test why",
      fixes: [],
      banners: [],
    });
    const parsed = parseHookReply(reply);
    expect(parsed).not.toBeNull();
    expect(parsed).not.toHaveProperty("cards");
  });

  it("parseHookReply keeps valid cutoff and covered and drops invalid ones", () => {
    const reply = JSON.stringify({
      faces: [],
      sees: "test",
      why: "test why",
      fixes: [],
      banners: [],
      cutoff: [0.5, 1, "x", -1],
      covered: [2, 3, null, -2],
    });
    const parsed = parseHookReply(reply);
    expect(parsed).not.toBeNull();
    expect(parsed?.cutoff).toEqual([0.5, 1]);
    expect(parsed?.covered).toEqual([2, 3]);
  });

  it("parseHookReply omits cutoff and covered keys when absent", () => {
    const reply = JSON.stringify({
      faces: [],
      sees: "test",
      why: "test why",
      fixes: [],
      banners: [],
    });
    const parsed = parseHookReply(reply);
    expect(parsed).not.toBeNull();
    expect(parsed).not.toHaveProperty("cutoff");
    expect(parsed).not.toHaveProperty("covered");
  });

  it("tiktok rules contain new banned words and rules", () => {
    expect(TIKTOK_RULES).toContain("eradicate");
    expect(TIKTOK_RULES).toContain("Smell cannot be seen");
    expect(TIKTOK_RULES).toContain("text-to-speech");
    expect(TIKTOK_RULES).toContain("credit her on screen");
  });

  it("non-tiktok hook prompt does not contain new tiktok rules", () => {
    const ask = {
      facts: normalFacts,
      measures: "Opening sound: 50%",
      frames: [{ time: 0, jpeg: "data:image/jpeg;base64,AAAA" }],
    };
    const messages = hookMessages(ask);
    const systemText = messages[0].content as string;
    expect(systemText).not.toContain("eradicate");
    expect(systemText).not.toContain("Smell cannot be seen");
    expect(systemText).not.toContain("text-to-speech");
    expect(systemText).not.toContain("credit her on screen");
  });

  it("tiktok rules contain the first-work-out rule", () => {
    expect(TIKTOK_RULES).toContain("First work out what the video is about");
  });

  it("tiktok rules contain new cat/smell focus rules", () => {
    expect(TIKTOK_RULES).toContain("not about the product or a shopping list");
    expect(TIKTOK_RULES).toContain("something should happen");
  });

  it("non-tiktok hook prompt does not contain the first-work-out rule", () => {
    const ask = {
      facts: normalFacts,
      measures: "Opening sound: 50%",
      frames: [{ time: 0, jpeg: "data:image/jpeg;base64,AAAA" }],
    };
    const messages = hookMessages(ask);
    const systemText = messages[0].content as string;
    expect(systemText).not.toContain("First work out what the video is about");
  });

  it("MORE_CHANGES mentions the playhead move rule", () => {
    expect(MORE_CHANGES).toContain('typing "go to 0:02" by itself moves the playhead');
    expect(MORE_CHANGES).toContain("never propose opening a tool for it");
  });
});

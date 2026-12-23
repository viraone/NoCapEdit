import { describe, expect, it } from "vitest";
import { chatMessages, CUT_AND_COVER_RULES } from "../../desktop/lib/reelChat.mjs";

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
});

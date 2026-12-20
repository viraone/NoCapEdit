import { describe, expect, it } from "vitest";
import { validChatAsk, chatMessages } from "../../desktop/lib/reelChat.mjs";

const PIC = "data:image/jpeg;base64,AAAA";
const base = {
  facts: "A video of 30 seconds.",
  turns: [
    { role: "you" as const, text: "first" },
    { role: "ai" as const, text: "answer" },
    { role: "you" as const, text: "why this opening?" },
  ],
};

describe("validChatAsk picture", () => {
  it("accepts a valid picture", () => {
    expect(validChatAsk(base)).toBe(true);
    expect(validChatAsk({ ...base, picture: PIC })).toBe(true);
  });

  it("rejects invalid pictures", () => {
    expect(validChatAsk({ ...base, picture: "" })).toBe(false);
    expect(validChatAsk({ ...base, picture: 5 })).toBe(false);
    expect(validChatAsk({ ...base, picture: "data:image/gif;base64,AAAA" })).toBe(false);
    expect(validChatAsk({ ...base, picture: "https://example.com/a.png" })).toBe(false);
    expect(validChatAsk({ ...base, picture: "data:text/html;base64,AAAA" })).toBe(false);
  });
});

describe("chatMessages picture", () => {
  it("uses string content without a picture", () => {
    const m = chatMessages(base);
    for (const msg of m) {
      expect(typeof msg.content).toBe("string");
    }
    expect(m[m.length - 1]).toEqual({ role: "user", content: "why this opening?" });
  });

  it("attaches the picture to the last user message", () => {
    const m = chatMessages({ ...base, picture: PIC });
    expect(m[m.length - 1].role).toBe("user");
    expect(m[m.length - 1].content).toEqual([
      { type: "text", text: "why this opening?" },
      { type: "image_url", image_url: { url: PIC } },
    ]);
    expect(m[1].content).toBe("first");
    expect(m[0].role).toBe("system");
    expect(typeof m[0].content).toBe("string");
  });

  it("combines hint and picture on the last user message", () => {
    const m = chatMessages({ ...base, picture: PIC, hint: "Use piece numbers." });
    const parts = m[m.length - 1].content as unknown as { type: string; text?: string; image_url?: { url: string } }[];
    expect(parts.length).toBe(2);
    expect(parts[0].type).toBe("text");
    expect(parts[0].text).toContain("why this opening?");
    expect(parts[0].text).toContain("Use piece numbers.");
    expect(parts[1]).toEqual({ type: "image_url", image_url: { url: PIC } });
  });

  it("never puts the picture in the system message", () => {
    const m = chatMessages({ ...base, picture: PIC });
    expect(m[0].content).not.toContain("base64");
  });
});

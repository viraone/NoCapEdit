// @vitest-environment node
import { describe, it, expect } from "vitest";
import { validHookAsk, hookMessages, parseHookReply } from "../../desktop/lib/hookCoach.mjs";

describe("validHookAsk", () => {
  it("returns true for a valid ask", () => {
    const ask = {
      facts: "x",
      measures: "",
      frames: [{ time: 0, jpeg: "data:image/jpeg;base64,QUJD" }],
    };
    expect(validHookAsk(ask)).toBe(true);
  });

  it("returns false for empty frames", () => {
    const ask = {
      facts: "x",
      measures: "",
      frames: [],
    };
    expect(validHookAsk(ask)).toBe(false);
  });

  it("returns false for 11 frames", () => {
    const frames = Array.from({ length: 11 }, (_, i) => ({
      time: i,
      jpeg: "data:image/jpeg;base64,QUJD",
    }));
    const ask = {
      facts: "x",
      measures: "",
      frames,
    };
    expect(validHookAsk(ask)).toBe(false);
  });

  it("returns false for a png url", () => {
    const ask = {
      facts: "x",
      measures: "",
      frames: [{ time: 0, jpeg: "data:image/png;base64,QUJD" }],
    };
    expect(validHookAsk(ask)).toBe(false);
  });

  it("returns false for time -1", () => {
    const ask = {
      facts: "x",
      measures: "",
      frames: [{ time: -1, jpeg: "data:image/jpeg;base64,QUJD" }],
    };
    expect(validHookAsk(ask)).toBe(false);
  });

  it("returns false for whitespace-only facts", () => {
    const ask = {
      facts: "   ",
      measures: "",
      frames: [{ time: 0, jpeg: "data:image/jpeg;base64,QUJD" }],
    };
    expect(validHookAsk(ask)).toBe(false);
  });
});

describe("hookMessages", () => {
  it("builds two messages with correct content structure", () => {
    const ask = {
      facts: "test facts",
      measures: "test measures",
      frames: [
        { time: 0, jpeg: "data:image/jpeg;base64,QUJD" },
        { time: 1.5, jpeg: "data:image/jpeg;base64,RkdI" },
      ],
    };
    const messages = hookMessages(ask);
    expect(messages).toHaveLength(2);
    expect(messages[0].role).toBe("system");
    expect(messages[1].role).toBe("user");

    const content = messages[1].content as unknown[];
    // 1 text block for facts/measures + 2 frames * 2 items each = 1 + 4 = 5
    expect(content).toHaveLength(1 + 2 * ask.frames.length);

    // Check image_url urls in frame order
    const imageUrls = content
      .filter((item) => (item as { type: string }).type === "image_url")
      .map((item) => (item as { image_url: { url: string } }).image_url.url);
    expect(imageUrls).toEqual([
      "data:image/jpeg;base64,QUJD",
      "data:image/jpeg;base64,RkdI",
    ]);

    // Check text label for first frame
    const textItems = content.filter((item) => (item as { type: string }).type === "text");
    expect((textItems[1] as { text: string }).text).toBe("Picture at 0.0 s:");
  });

  it("system message explains the opening sound percentage", () => {
    const ask = {
      facts: "test facts",
      measures: "test measures",
      frames: [{ time: 0, jpeg: "data:image/jpeg;base64,QUJD" }],
    };
    const messages = hookMessages(ask);
    const system = messages[0].content as string;
    expect(system).toContain("never suggest raising the overall volume to improve it");
  });

  it("system message explains caption line times", () => {
    const ask = {
      facts: "test facts",
      measures: "test measures",
      frames: [{ time: 0, jpeg: "data:image/jpeg;base64,QUJD" }],
    };
    const messages = hookMessages(ask);
    const system = messages[0].content as string;
    expect(system).toContain("never guess a time from a neighbouring line");
  });
});

describe("parseHookReply", () => {
  it("parses a reply wrapped in a markdown fence", () => {
    const reply = '```json\n{"faces":[],"sees":"a","why":"b","fixes":[],"banners":[]}\n```';
    const result = parseHookReply(reply);
    expect(result).not.toBeNull();
    expect(result?.why).toBe("b");
  });

  it("drops a face value of huge", () => {
    const reply = '{"faces":[{"time":0,"face":"huge"}],"sees":"a","why":"b","fixes":[],"banners":[]}';
    const result = parseHookReply(reply);
    expect(result).not.toBeNull();
    expect(result?.faces).toHaveLength(0);
  });

  it("drops an emoji banner", () => {
    const reply = '{"faces":[],"sees":"a","why":"b","fixes":[],"banners":[{"text":"Hello 🎉","why":"w"}]}';
    const result = parseHookReply(reply);
    expect(result).not.toBeNull();
    expect(result?.banners).toHaveLength(0);
  });

  it("drops a # banner", () => {
    const reply = '{"faces":[],"sees":"a","why":"b","fixes":[],"banners":[{"text":"#tag","why":"w"}]}';
    const result = parseHookReply(reply);
    expect(result).not.toBeNull();
    expect(result?.banners).toHaveLength(0);
  });

  it("drops a duplicate banner differing only in case", () => {
    const reply = '{"faces":[],"sees":"a","why":"b","fixes":[],"banners":[{"text":"Hello","why":"w1"},{"text":"hello","why":"w2"}]}';
    const result = parseHookReply(reply);
    expect(result).not.toBeNull();
    expect(result?.banners).toHaveLength(1);
    expect(result?.banners[0].text).toBe("Hello");
  });

  it("keeps at most 3 banners", () => {
    const reply = '{"faces":[],"sees":"a","why":"b","fixes":[],"banners":[{"text":"A","why":"w"},{"text":"B","why":"w"},{"text":"C","why":"w"},{"text":"D","why":"w"}]}';
    const result = parseHookReply(reply);
    expect(result).not.toBeNull();
    expect(result?.banners).toHaveLength(3);
  });

  it("keeps at most 3 fixes", () => {
    const reply = '{"faces":[],"sees":"a","why":"b","fixes":["a","b","c","d"],"banners":[]}';
    const result = parseHookReply(reply);
    expect(result).not.toBeNull();
    expect(result?.fixes).toHaveLength(3);
  });

  it("returns null for hello", () => {
    expect(parseHookReply("hello")).toBeNull();
  });

  it("returns null for {}", () => {
    expect(parseHookReply("{}")).toBeNull();
  });
});

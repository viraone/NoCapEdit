import { describe, it, expect } from "vitest";
import { validWatchAsk, watchMessages, parseWatchReply, SCENE_TAGS } from "../../desktop/lib/watchVideo.mjs";

const JPEG = "data:image/jpeg;base64," + "A".repeat(100);

describe("validWatchAsk", () => {
  it("accepts a valid ask", () => {
    expect(validWatchAsk({ duration: 10, transcript: "hello", frames: [{ time: 0, jpeg: JPEG }] })).toBe(true);
  });

  it("rejects non-object", () => {
    expect(validWatchAsk(null)).toBe(false);
    expect(validWatchAsk("x")).toBe(false);
  });

  it("rejects duration 0", () => {
    expect(validWatchAsk({ duration: 0, transcript: "", frames: [{ time: 0, jpeg: JPEG }] })).toBe(false);
  });

  it("rejects negative duration", () => {
    expect(validWatchAsk({ duration: -1, transcript: "", frames: [{ time: 0, jpeg: JPEG }] })).toBe(false);
  });

  it("rejects non-finite duration", () => {
    expect(validWatchAsk({ duration: Infinity, transcript: "", frames: [{ time: 0, jpeg: JPEG }] })).toBe(false);
    expect(validWatchAsk({ duration: NaN, transcript: "", frames: [{ time: 0, jpeg: JPEG }] })).toBe(false);
  });

  it("rejects 0 frames", () => {
    expect(validWatchAsk({ duration: 10, transcript: "", frames: [] })).toBe(false);
  });

  it("rejects 17 frames", () => {
    const frames = Array.from({ length: 17 }, (_, i) => ({ time: i, jpeg: JPEG }));
    expect(validWatchAsk({ duration: 10, transcript: "", frames })).toBe(false);
  });

  it("accepts 16 frames", () => {
    const frames = Array.from({ length: 16 }, (_, i) => ({ time: i, jpeg: JPEG }));
    expect(validWatchAsk({ duration: 10, transcript: "", frames })).toBe(true);
  });

  it("rejects bad jpeg prefix", () => {
    expect(validWatchAsk({ duration: 10, transcript: "", frames: [{ time: 0, jpeg: "data:image/png;base64,AAA" }] })).toBe(false);
  });

  it("rejects empty base64 part", () => {
    expect(validWatchAsk({ duration: 10, transcript: "", frames: [{ time: 0, jpeg: "data:image/jpeg;base64," }] })).toBe(false);
  });

  it("rejects transcript too long", () => {
    expect(validWatchAsk({ duration: 10, transcript: "x".repeat(14001), frames: [{ time: 0, jpeg: JPEG }] })).toBe(false);
  });

  it("accepts empty transcript", () => {
    expect(validWatchAsk({ duration: 10, transcript: "", frames: [{ time: 0, jpeg: JPEG }] })).toBe(true);
  });

  it("rejects bad frame time", () => {
    expect(validWatchAsk({ duration: 10, transcript: "", frames: [{ time: -1, jpeg: JPEG }] })).toBe(false);
    expect(validWatchAsk({ duration: 10, transcript: "", frames: [{ time: NaN, jpeg: JPEG }] })).toBe(false);
  });
});

describe("watchMessages", () => {
  it("includes transcript in user message", () => {
    const msgs = watchMessages({ duration: 12.5, transcript: "hello world", frames: [{ time: 1.2, jpeg: JPEG }] });
    expect(msgs[0].role).toBe("system");
    expect(msgs[1].role).toBe("user");
    const content = msgs[1].content as { type: string; text?: string; image_url?: { url: string } }[];
    expect(content[0].text).toContain("hello world");
    expect(content[0].text).toContain("12.5");
  });

  it("uses 'No speech was heard.' when transcript empty", () => {
    const msgs = watchMessages({ duration: 5, transcript: "", frames: [{ time: 0, jpeg: JPEG }] });
    const content = msgs[1].content as { type: string; text?: string; image_url?: { url: string } }[];
    expect(content[0].text).toContain("No speech was heard.");
  });

  it("has one image_url per frame", () => {
    const frames = [
      { time: 0, jpeg: JPEG },
      { time: 5.5, jpeg: JPEG },
    ];
    const msgs = watchMessages({ duration: 10, transcript: "hi", frames });
    const content = msgs[1].content as { type: string; text?: string; image_url?: { url: string } }[];
    const images = content.filter((c) => c.type === "image_url");
    expect(images.length).toBe(2);
    expect(images[0].image_url?.url).toBe(JPEG);
  });

  it("labels each picture with its time", () => {
    const msgs = watchMessages({ duration: 10, transcript: "hi", frames: [{ time: 12.5, jpeg: JPEG }] });
    const content = msgs[1].content as { type: string; text?: string; image_url?: { url: string } }[];
    const label = content.find((c) => c.type === "text" && c.text?.includes("Picture 1"));
    expect(label?.text).toContain("0:12");
  });

  it("labels pictures with Picture N (at M:SS)", () => {
    const msgs = watchMessages({ duration: 100, transcript: "hi", frames: [{ time: 0.5, jpeg: JPEG }, { time: 75.4, jpeg: JPEG }] });
    const content = msgs[1].content as { type: string; text?: string; image_url?: { url: string } }[];
    const texts = content.filter((c) => c.type === "text").map((c) => c.text);
    expect(texts).toContain("Picture 1 (at 0:00)");
    expect(texts).toContain("Picture 2 (at 1:15)");
  });

  it("system prompt mentions downside ending", () => {
    const msgs = watchMessages({ duration: 10, transcript: "hi", frames: [{ time: 0, jpeg: JPEG }] });
    expect(msgs[0].content).toContain("downside");
  });
});

describe("parseWatchReply", () => {
  it("parses plain JSON", () => {
    const r = parseWatchReply('{"about":"A cat plays","kind":"cat"}');
    expect(r).toEqual({ about: "A cat plays", kind: "cat", scenes: [] });
  });

  it("parses fenced JSON", () => {
    const r = parseWatchReply('```json\n{"about":"A review","kind":"review"}\n```');
    expect(r).toEqual({ about: "A review", kind: "review", scenes: [] });
  });

  it("parses JSON with surrounding text", () => {
    const r = parseWatchReply('Here is the result: {"about":"X","kind":"cat"} done');
    expect(r).toEqual({ about: "X", kind: "cat", scenes: [] });
  });

  it("accepts any case for kind", () => {
    expect(parseWatchReply('{"about":"x","kind":"CAT"}')?.kind).toBe("cat");
    expect(parseWatchReply('{"about":"x","kind":"Review"}')?.kind).toBe("review");
  });

  it("returns null for bad kind", () => {
    expect(parseWatchReply('{"about":"x","kind":"dog"}')).toBeNull();
    expect(parseWatchReply('{"about":"x","kind":""}')).toBeNull();
  });

  it("returns null for empty about", () => {
    expect(parseWatchReply('{"about":"","kind":"cat"}')).toBeNull();
    expect(parseWatchReply('{"about":"   ","kind":"cat"}')).toBeNull();
  });

  it("returns null for garbage", () => {
    expect(parseWatchReply("not json")).toBeNull();
    expect(parseWatchReply(null)).toBeNull();
    expect(parseWatchReply(undefined)).toBeNull();
  });

  it("collapses whitespace and trims about", () => {
    const r = parseWatchReply('{"about":"  hello   world  ","kind":"cat"}');
    expect(r?.about).toBe("hello world");
  });

  it("cuts about to 300 chars", () => {
    const long = "a".repeat(400);
    const r = parseWatchReply(JSON.stringify({ about: long, kind: "cat" }));
    expect(r?.about.length).toBe(300);
  });

  it("parses scenes example", () => {
    const r = parseWatchReply('{"about":"A woman reviews a purifier.","kind":"review","scenes":[{"n":2,"shows":"Hands  open the purifier","tags":["Product_In_Use","product_still","filter","dog"]},{"n":1,"shows":"A woman talks","tags":["face"]},{"n":9,"shows":"x","tags":[]},{"n":2,"shows":"again","tags":[]}]}', [0.5, 12, 30]);
    expect(r).toEqual({
      about: "A woman reviews a purifier.",
      kind: "review",
      scenes: [
        { time: 0.5, shows: "A woman talks", tags: ["face"] },
        { time: 12, shows: "Hands open the purifier", tags: ["product_in_use", "filter"] },
      ],
    });
  });

  it("returns empty scenes when times missing", () => {
    const r = parseWatchReply('{"about":"x y","kind":"cat"}');
    expect(r).toEqual({ about: "x y", kind: "cat", scenes: [] });
  });

  it("returns empty scenes when scenes is a string", () => {
    const r = parseWatchReply('{"about":"x","kind":"cat","scenes":"nope"}', [0]);
    expect(r?.scenes).toEqual([]);
  });

  it("skips bad scene entries", () => {
    const r = parseWatchReply('{"about":"x","kind":"cat","scenes":[{"n":0,"shows":"a","tags":[]},{"n":1.5,"shows":"b","tags":[]},{"n":1,"shows":"   ","tags":[]}]}', [0]);
    expect(r?.scenes).toEqual([]);
  });

  it("returns empty scenes when times missing even if scenes present", () => {
    const r = parseWatchReply('{"about":"x","kind":"cat","scenes":[{"n":1,"shows":"a","tags":[]}]}');
    expect(r?.scenes).toEqual([]);
  });

  it("keeps a valid ending", () => {
    const r = parseWatchReply('{"about":"x","kind":"review","ending":"Downside"}');
    expect(r).toEqual({ about: "x", kind: "review", scenes: [], ending: "downside" });
  });

  it("drops a bad ending", () => {
    const r = parseWatchReply('{"about":"x","kind":"review","ending":"maybe"}');
    expect(r).toEqual({ about: "x", kind: "review", scenes: [] });
  });

  it("omits ending when missing", () => {
    const r = parseWatchReply('{"about":"x","kind":"cat"}');
    expect(r).toEqual({ about: "x", kind: "cat", scenes: [] });
  });
});

describe("SCENE_TAGS", () => {
  it("has exactly the seven names", () => {
    expect(SCENE_TAGS).toEqual(["product_in_use", "product_still", "filter", "cat", "face", "problem", "words"]);
  });
});

import { describe, it, expect } from "vitest";
import {
  SHOT_KINDS,
  shotMessages,
  parseShot,
  suggestMessages,
  parseSuggestions,
  FALLBACK_WORDS,
} from "../../desktop/lib/reelSuggest.mjs";

describe("shotMessages", () => {
  it("adds the data prefix once", () => {
    const msgs = shotMessages("abc");
    const content = msgs[1].content as { type: string; image_url?: { url: string } }[];
    const url = content[1].image_url?.url;
    expect(url).toBe("data:image/jpeg;base64,abc");
  });
  it("does not double the prefix", () => {
    const msgs = shotMessages("data:image/jpeg;base64,abc");
    const content = msgs[1].content as { type: string; image_url?: { url: string } }[];
    const url = content[1].image_url?.url;
    expect(url).toBe("data:image/jpeg;base64,abc");
  });
  it("exports SHOT_KINDS", () => {
    expect(SHOT_KINDS).toContain("cat");
  });
});

describe("parseShot", () => {
  it("parses a fenced kind", () => {
    const r = parseShot("```json\n{\"kind\":\"cat\",\"what\":\"a cat\"}\n```");
    expect(r).toEqual({ kind: "cat", what: "a cat" });
  });
  it("rejects unknown kind", () => {
    expect(parseShot("{\"kind\":\"dog\",\"what\":\"x\"}")).toBeNull();
  });
  it("cuts what to 80", () => {
    const r = parseShot(`{"kind":"cat","what":"${"a".repeat(100)}"}`);
    expect(r?.what.length).toBe(80);
  });
});

describe("suggestMessages", () => {
  it("builds system + user text", () => {
    const msgs = suggestMessages({ reel: [{ n: 1, seconds: 3, text: "hi" }], shots: [{ id: 1, seconds: 2, text: "t", kind: "cat", what: "w" }] });
    expect(msgs[0].role).toBe("system");
    expect(typeof msgs[1].content).toBe("string");
  });
  it("includes kind in reel line when present", () => {
    const msgs = suggestMessages({ reel: [{ n: 1, seconds: 3, text: "hi", kind: "product in use", what: "mounted" }], shots: [] });
    expect(msgs[1].content).toContain("(product in use)");
  });
});

describe("parseSuggestions", () => {
  it("null when add not array", () => {
    expect(parseSuggestions("{\"add\":{}}", 3, 2)).toBeNull();
  });
  it("drops non-consecutive ids", () => {
    const r = parseSuggestions("{\"add\":[{\"ids\":[1,3],\"after\":0,\"title\":\"t\",\"why\":\"w\"}]}", 3, 2);
    expect(r?.add.length).toBe(0);
  });
  it("drops reused ids", () => {
    const r = parseSuggestions("{\"add\":[{\"ids\":[1],\"after\":0,\"title\":\"t\",\"why\":\"w\"},{\"ids\":[1],\"after\":0,\"title\":\"t\",\"why\":\"w\"}]}", 3, 2);
    expect(r?.add.length).toBe(1);
  });
  it("clamps after and keeps max 3", () => {
    const r = parseSuggestions("{\"add\":[{\"ids\":[1],\"after\":99,\"title\":\"t\",\"why\":\"w\"},{\"ids\":[2],\"after\":-5,\"title\":\"t\",\"why\":\"w\"},{\"ids\":[3],\"after\":1,\"title\":\"t\",\"why\":\"w\"},{\"ids\":[4],\"after\":1,\"title\":\"t\",\"why\":\"w\"}]}", 4, 2);
    expect(r?.add.length).toBe(3);
    expect(r?.add[0].after).toBe(2);
    expect(r?.add[1].after).toBe(0);
  });
  it("words null unless non-empty text", () => {
    expect(parseSuggestions("{\"add\":[],\"words\":{\"text\":\"\",\"why\":\"w\"}}", 3, 2)?.words?.text).toBe(FALLBACK_WORDS);
    expect(parseSuggestions("{\"add\":[],\"words\":{\"text\":\"hi\",\"why\":\"w\"}}", 3, 2)?.words?.text).toBe(FALLBACK_WORDS);
  });
  it("words null -> fallback", () => {
    expect(parseSuggestions("{\"add\":[],\"words\":null}", 3, 2)?.words?.text).toBe(FALLBACK_WORDS);
  });
  it("words omitted -> fallback", () => {
    expect(parseSuggestions("{\"add\":[]}", 3, 2)?.words?.text).toBe(FALLBACK_WORDS);
  });
  it("unlisted sentence -> fallback", () => {
    expect(parseSuggestions("{\"add\":[],\"words\":{\"text\":\"Litter box odor gone instantly\",\"why\":\"w\"}}", 3, 2)?.words?.text).toBe(FALLBACK_WORDS);
  });
  it("allowed line in different case -> canonical spelling kept", () => {
    expect(parseSuggestions("{\"add\":[],\"words\":{\"text\":\"DOES YOUR HOUSE SMELL LIKE THE LITTER BOX?\",\"why\":\"w\"}}", 3, 2)?.words?.text).toBe(FALLBACK_WORDS);
  });
});

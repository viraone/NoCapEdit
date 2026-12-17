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
  it("why with two sentences keeps the first", () => {
    const r = parseSuggestions("{\"add\":[{\"ids\":[1],\"after\":0,\"title\":\"t\",\"why\":\"Shows the purifier working. It removes odor fast.\"}]}", 3, 2);
    expect(r?.add[0].why).toBe("Shows the purifier working.");
  });
  it("200-character single sentence is cut with ellipsis", () => {
    const words = [];
    let len = 0;
    while (len < 200) {
      const w = "word";
      if (len + w.length + 1 > 200) break;
      words.push(w);
      len += w.length + 1;
    }
    const why = words.join(" ") + ".";
    expect(why.length).toBeGreaterThan(160);
    const r = parseSuggestions(`{"add":[{"ids":[1],"after":0,"title":"t","why":"${why}"}]}`, 3, 2);
    expect(r?.add[0].why.endsWith("…")).toBe(true);
    expect(r?.add[0].why.length).toBeLessThanOrEqual(161);
  });
  it("title over 60 chars is cut at last space before 60", () => {
    const title = "Purifier mounted on the litter box beside the sleeping cat in the quiet room";
    expect(title.length).toBeGreaterThan(60);
    const r = parseSuggestions(`{"add":[{"ids":[1],"after":0,"title":"${title}","why":"w"}]}`, 3, 2);
    expect(r?.add[0].title.length).toBeLessThanOrEqual(60);
    expect(r?.add[0].title.endsWith(" ")).toBe(false);
  });
  it("normal short why is unchanged", () => {
    const r = parseSuggestions("{\"add\":[{\"ids\":[1],\"after\":0,\"title\":\"t\",\"why\":\"Shows the purifier working.\"}]}", 3, 2);
    expect(r?.add[0].why).toBe("Shows the purifier working.");
  });
});

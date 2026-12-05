// @vitest-environment node
import { describe, it, expect } from "vitest";
import { validCoverAsk, coverMessages, parseCoverReply } from "../../desktop/lib/coverPick.mjs";

const JPEG = "data:image/jpeg;base64," + "A".repeat(100);

describe("validCoverAsk", () => {
  it("accepts a valid ask", () => {
    expect(validCoverAsk({ facts: "hi", frames: [{ time: 0, jpeg: JPEG }] })).toBe(true);
  });
  it("rejects empty facts", () => {
    expect(validCoverAsk({ facts: "   ", frames: [{ time: 0, jpeg: JPEG }] })).toBe(false);
  });
  it("rejects too many frames", () => {
    const frames = Array.from({ length: 11 }, () => ({ time: 0, jpeg: JPEG }));
    expect(validCoverAsk({ facts: "hi", frames })).toBe(false);
  });
});

describe("coverMessages", () => {
  it("builds system + user with labels", () => {
    const msgs = coverMessages({ facts: "F", frames: [{ time: 1.25, jpeg: JPEG }] });
    expect(msgs[0].role).toBe("system");
    const content = msgs[1].content as { type: string; text?: string }[];
    expect(content[0].text).toBe("Facts about the video:\nF");
    expect(content[1].text).toBe("Still number 0 (at 1.3 s):");
    expect(content[2].type).toBe("image_url");
  });
});

describe("parseCoverReply", () => {
  it("returns null without JSON", () => {
    expect(parseCoverReply("no json", 3)).toBeNull();
  });
  it("returns null when best out of range", () => {
    expect(parseCoverReply('{"best":5,"why":"x","titles":["a"],"watermarks":""}', 3)).toBeNull();
  });
  it("parses a good reply", () => {
    const r = parseCoverReply('{"best":1,"why":"  hi  ","titles":["A","a","B","C","D"],"watermarks":"None"}', 3);
    expect(r).not.toBeNull();
    expect(r!.best).toBe(1);
    expect(r!.why).toBe("hi");
    expect(r!.titles).toEqual(["A", "B", "C"]);
    expect(r!.watermarks).toBe("");
  });
  it("prefers short titles (3 words or fewer) first", () => {
    const r = parseCoverReply('{"best":0,"why":"x","titles":["Why you should never date Jordan","Jordan Girls","Psychopath Test","Named Jordan"],"watermarks":""}', 3);
    expect(r).not.toBeNull();
    expect(r!.titles).toEqual(["Jordan Girls", "Psychopath Test", "Named Jordan"]);
  });
  it("orders short before long", () => {
    const r = parseCoverReply('{"best":0,"why":"x","titles":["One two three four","Cats"],"watermarks":""}', 3);
    expect(r).not.toBeNull();
    expect(r!.titles).toEqual(["Cats", "One two three four"]);
  });
});

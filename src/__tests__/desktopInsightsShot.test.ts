// @vitest-environment node
import { describe, it, expect } from "vitest";
import { validShotAsk, shotMessages, parseShotReply } from "../../desktop/lib/insightsShot.mjs";

const PREFIX = "data:image/jpeg;base64,";
const validJpeg = PREFIX + "aGVsbG8=";

describe("validShotAsk", () => {
  it("accepts 1..4 valid jpegs", () => {
    expect(validShotAsk({ jpegs: [validJpeg] })).toBe(true);
    expect(validShotAsk({ jpegs: [validJpeg, validJpeg, validJpeg, validJpeg] })).toBe(true);
  });

  it("rejects empty or too many jpegs", () => {
    expect(validShotAsk({ jpegs: [] })).toBe(false);
    expect(validShotAsk({ jpegs: [validJpeg, validJpeg, validJpeg, validJpeg, validJpeg] })).toBe(false);
  });

  it("rejects non-array or missing jpegs", () => {
    expect(validShotAsk({})).toBe(false);
    expect(validShotAsk({ jpegs: "x" })).toBe(false);
    expect(validShotAsk(null)).toBe(false);
    expect(validShotAsk(undefined)).toBe(false);
  });

  it("rejects non-string entries", () => {
    expect(validShotAsk({ jpegs: [123] })).toBe(false);
    expect(validShotAsk({ jpegs: [null] })).toBe(false);
  });

  it("rejects wrong prefix", () => {
    expect(validShotAsk({ jpegs: ["data:image/png;base64,aGVsbG8="] })).toBe(false);
    expect(validShotAsk({ jpegs: ["aGVsbG8="] })).toBe(false);
  });

  it("rejects empty base64 part", () => {
    expect(validShotAsk({ jpegs: [PREFIX] })).toBe(false);
  });

  it("rejects non-base64 characters", () => {
    expect(validShotAsk({ jpegs: [PREFIX + "abc!@#"] })).toBe(false);
  });

  it("rejects too long", () => {
    const long = PREFIX + "a".repeat(900000);
    expect(validShotAsk({ jpegs: [long] })).toBe(false);
  });
});

describe("shotMessages", () => {
  it("returns system then user with text and images", () => {
    const msgs = shotMessages({ jpegs: [validJpeg, validJpeg] });
    expect(msgs).toHaveLength(2);
    expect(msgs[0].role).toBe("system");
    expect(typeof msgs[0].content).toBe("string");
    expect(msgs[1].role).toBe("user");
    const content = msgs[1].content as unknown[];
    expect(content[0]).toEqual({ type: "text", text: "Screenshots of the Insights page:" });
    expect(content[1]).toEqual({ type: "image_url", image_url: { url: validJpeg } });
    expect(content[2]).toEqual({ type: "image_url", image_url: { url: validJpeg } });
  });
});

describe("parseShotReply", () => {
  it("returns null without a JSON object", () => {
    expect(parseShotReply("no json here")).toBeNull();
    expect(parseShotReply(null)).toBeNull();
    expect(parseShotReply(undefined)).toBeNull();
    expect(parseShotReply(123)).toBeNull();
  });

  it("returns null when all nine are empty", () => {
    expect(parseShotReply('{"views":"","reach":"","avgWatch":"","skip":"","likes":"","comments":"","sends":"","saves":"","follows":""}')).toBeNull();
  });

  it("returns exactly nine string keys", () => {
    const r = parseShotReply('{"views":"1,234","reach":"12.5K","avgWatch":"8s","skip":"45%","likes":"","comments":"","sends":"","saves":"","follows":""}');
    expect(r).not.toBeNull();
    expect(Object.keys(r!).sort()).toEqual(["avgWatch","comments","follows","likes","reach","saves","sends","skip","views"]);
    for (const v of Object.values(r!)) expect(typeof v).toBe("string");
  });

  it("trims strings", () => {
    const r = parseShotReply('{"views":"  1,234  ","reach":"","avgWatch":"","skip":"","likes":"","comments":"","sends":"","saves":"","follows":""}');
    expect(r!.views).toBe("1,234");
  });

  it("numbers become strings", () => {
    const r = parseShotReply('{"views":1234,"reach":"","avgWatch":"","skip":"","likes":"","comments":"","sends":"","saves":"","follows":""}');
    expect(r!.views).toBe("1234");
  });

  it("values longer than 20 chars become empty", () => {
    const long = "1".repeat(21);
    const r = parseShotReply(`{"views":"${long}","reach":"1","avgWatch":"","skip":"","likes":"","comments":"","sends":"","saves":"","follows":""}`);
    expect(r!.views).toBe("");
    expect(r!.reach).toBe("1");
  });

  it("values without a digit become empty", () => {
    const r = parseShotReply('{"views":"abc","reach":"1","avgWatch":"","skip":"","likes":"","comments":"","sends":"","saves":"","follows":""}');
    expect(r!.views).toBe("");
    expect(r!.reach).toBe("1");
  });

  it("extracts JSON from surrounding text", () => {
    const r = parseShotReply('Here is the result: {"views":"100","reach":"","avgWatch":"","skip":"","likes":"","comments":"","sends":"","saves":"","follows":""} done');
    expect(r!.views).toBe("100");
  });
});

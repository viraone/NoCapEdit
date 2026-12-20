import { describe, expect, it } from "vitest";
import { PICTURE_MAX, UNSEEN_NOTE, askWithoutPicture, validPicture, attachPicture, withoutPicture } from "../../desktop/lib/chatPicture.mjs";

const PIC = "data:image/jpeg;base64,AAAA";

describe("validPicture", () => {
  it("accepts undefined", () => {
    expect(validPicture(undefined)).toBe(true);
  });

  it("rejects non-strings", () => {
    expect(validPicture(null)).toBe(false);
    expect(validPicture(5)).toBe(false);
    expect(validPicture({})).toBe(false);
  });

  it("rejects empty string", () => {
    expect(validPicture("")).toBe(false);
  });

  it("accepts valid jpeg, png, webp", () => {
    expect(validPicture("data:image/jpeg;base64,AAAA")).toBe(true);
    expect(validPicture("data:image/png;base64,AAAA")).toBe(true);
    expect(validPicture("data:image/webp;base64,AAAA")).toBe(true);
  });

  it("rejects gif", () => {
    expect(validPicture("data:image/gif;base64,AAAA")).toBe(false);
  });

  it("rejects text/html", () => {
    expect(validPicture("data:text/html;base64,AAAA")).toBe(false);
  });

  it("rejects strings with spaces or line breaks", () => {
    expect(validPicture("data:image/jpeg;base64,AAAA ")).toBe(false);
    expect(validPicture("data:image/jpeg;base64,AAAA\n")).toBe(false);
  });

  it("accepts exactly PICTURE_MAX length", () => {
    const valid = "data:image/png;base64," + "A".repeat(PICTURE_MAX - 22);
    expect(valid.length).toBe(PICTURE_MAX);
    expect(validPicture(valid)).toBe(true);
  });

  it("rejects one character longer than PICTURE_MAX", () => {
    const tooLong = "data:image/png;base64," + "A".repeat(PICTURE_MAX - 22 + 1);
    expect(tooLong.length).toBe(PICTURE_MAX + 1);
    expect(validPicture(tooLong)).toBe(false);
  });
});

describe("attachPicture", () => {
  it("returns same array for undefined picture", () => {
    const messages = [{ role: "user", content: "hi" }];
    expect(attachPicture(messages, undefined)).toBe(messages);
  });

  it("returns same array for empty string picture", () => {
    const messages = [{ role: "user", content: "hi" }];
    expect(attachPicture(messages, "")).toBe(messages);
  });

  it("returns same array when no user message", () => {
    const messages = [{ role: "system", content: "sys" }];
    expect(attachPicture(messages, PIC)).toBe(messages);
  });

  it("attaches to last user message and leaves others untouched", () => {
    const sys = { role: "system", content: "sys" };
    const user1 = { role: "user", content: "one" };
    const asst = { role: "assistant", content: "two" };
    const user2 = { role: "user", content: "three" };
    const messages = [sys, user1, asst, user2];

    const result = attachPicture(messages, PIC);

    expect(result).not.toBe(messages);
    expect(result[0]).toBe(sys);
    expect(result[1]).toBe(user1);
    expect(result[2]).toBe(asst);
    expect(result[3]).not.toBe(user2);
    expect(result[3].role).toBe("user");
    expect(result[3].content).toEqual([
      { type: "text", text: "three" },
      { type: "image_url", image_url: { url: PIC } },
    ]);
  });
});

describe("withoutPicture", () => {
  it("removes picture key", () => {
    const ask = { facts: "f", turns: [], picture: "data:image/jpeg;base64,AAAA" };
    const result = withoutPicture(ask);
    expect(result).toEqual({ facts: "f", turns: [] });
    expect("picture" in result).toBe(false);
  });

  it("returns copy for ask without picture", () => {
    const ask = { facts: "f", turns: [] };
    const result = withoutPicture(ask);
    expect(result).toEqual(ask);
    expect(result).not.toBe(ask);
  });
});

describe("askWithoutPicture", () => {
  it("drops the picture and says it was not sent", () => {
    const ask = { facts: "f", turns: [], picture: PIC };
    const result = askWithoutPicture(ask);
    expect("picture" in result).toBe(false);
    expect(result.facts).toBe("f" + UNSEEN_NOTE);
    expect(JSON.stringify(result)).not.toContain("base64");
  });

  it("leaves an ask without a picture as it is", () => {
    const ask = { facts: "f", turns: [] };
    expect(askWithoutPicture(ask)).toBe(ask);
  });
});

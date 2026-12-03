// @vitest-environment node
import { describe, it, expect } from "vitest";
import { validPackageAsk, packageMessages, parsePackageReply } from "../../desktop/lib/postPackage.mjs";

describe("validPackageAsk", () => {
  it("accepts a valid ask", () => {
    expect(validPackageAsk({ facts: "a joke" })).toBe(true);
  });
  it("rejects empty facts", () => {
    expect(validPackageAsk({ facts: "   " })).toBe(false);
  });
  it("rejects too long facts", () => {
    expect(validPackageAsk({ facts: "a".repeat(20001) })).toBe(false);
  });
  it("rejects non-object", () => {
    expect(validPackageAsk(null)).toBe(false);
    expect(validPackageAsk("x")).toBe(false);
  });
});

describe("packageMessages", () => {
  it("returns system and user", () => {
    const msgs = packageMessages({ facts: "test facts" });
    expect(msgs.length).toBe(2);
    expect(msgs[0].role).toBe("system");
    expect(msgs[1].role).toBe("user");
    expect(msgs[1].content).toContain("test facts");
  });
});

describe("parsePackageReply", () => {
  it("returns null for non-string", () => {
    expect(parsePackageReply(null)).toBeNull();
  });
  it("returns null for no JSON", () => {
    expect(parsePackageReply("no json here")).toBeNull();
  });
  it("returns null for empty caption", () => {
    expect(parsePackageReply('{"caption":"","hashtags":["#a"]}')).toBeNull();
  });
  it("parses valid reply", () => {
    const r = parsePackageReply('{"caption":"Hello","hashtags":["#a","#b"],"firstComment":"Hi","sendReason":"Why"}');
    expect(r).not.toBeNull();
    expect(r!.caption).toBe("Hello");
    expect(r!.hashtags).toEqual(["#a", "#b"]);
    expect(r!.firstComment).toBe("Hi");
    expect(r!.sendReason).toBe("Why");
  });
  it("removes @ mentions", () => {
    const r = parsePackageReply('{"caption":"Hello @user world","hashtags":["#a"],"firstComment":"","sendReason":""}');
    expect(r!.caption).toBe("Hello world");
  });
  it("dedupes hashtags case-insensitively", () => {
    const r = parsePackageReply('{"caption":"C","hashtags":["#A","#a","#B"],"firstComment":"","sendReason":""}');
    expect(r!.hashtags).toEqual(["#A", "#B"]);
  });
  it("caps hashtags at 8", () => {
    const tags = Array.from({ length: 10 }, (_, i) => `#t${i}`);
    const r = parsePackageReply(JSON.stringify({ caption: "C", hashtags: tags, firstComment: "", sendReason: "" }));
    expect(r!.hashtags.length).toBe(8);
  });
  it("parses hashtags as a single string", () => {
    const r = parsePackageReply('{"caption":"C","hashtags":"#a #b,#c","firstComment":"","sendReason":""}');
    expect(r!.hashtags).toEqual(["#a", "#b", "#c"]);
  });
  it("extracts hashtags from caption when hashtags field is missing", () => {
    const r = parsePackageReply('{"caption":"Big night #comedy #openmic","firstComment":"","sendReason":""}');
    expect(r).not.toBeNull();
    expect(r!.caption).toBe("Big night");
    expect(r!.hashtags).toEqual(["#comedy", "#openmic"]);
  });
});

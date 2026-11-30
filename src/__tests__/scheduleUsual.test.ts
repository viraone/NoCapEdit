import { describe, it, expect } from "vitest";
import { parseUsual, usualSummary, type Usual } from "@/lib/schedule/usual";

describe("parseUsual", () => {
  it("returns null for null input", () => {
    expect(parseUsual(null)).toBeNull();
  });

  it("returns null for invalid JSON", () => {
    expect(parseUsual("not json")).toBeNull();
  });

  it("returns null for non-object JSON", () => {
    expect(parseUsual('"hello"')).toBeNull();
    expect(parseUsual("42")).toBeNull();
    expect(parseUsual("[]")).toBeNull();
  });

  it("returns null when a text field is missing or not a string", () => {
    expect(parseUsual(JSON.stringify({ linkUrl: "x", linkLabel: "y", mentionText: "z", highlight: "w" }))).toBeNull();
    expect(parseUsual(JSON.stringify({ linkUrl: 1, linkLabel: "y", linkAt: "top", mentionText: "z", highlight: "w" }))).toBeNull();
  });

  it("coerces unknown linkAt to bottom", () => {
    const result = parseUsual(
      JSON.stringify({ linkUrl: "u", linkLabel: "l", linkAt: "weird", mentionText: "m", highlight: "h" })
    );
    expect(result).not.toBeNull();
    expect(result!.linkAt).toBe("bottom");
  });

  it("drops extra keys", () => {
    const result = parseUsual(
      JSON.stringify({ linkUrl: "u", linkLabel: "l", linkAt: "top", mentionText: "m", highlight: "h", extra: "x" })
    );
    expect(result).not.toBeNull();
    expect(Object.keys(result!).sort()).toEqual(["highlight", "linkAt", "linkLabel", "linkUrl", "mentionText"]);
  });

  it("parses a valid object", () => {
    const raw = JSON.stringify({ linkUrl: "https://x.com", linkLabel: "X", linkAt: "middle", mentionText: "@a @b", highlight: "Hi" });
    const result = parseUsual(raw);
    expect(result).toEqual({ linkUrl: "https://x.com", linkLabel: "X", linkAt: "middle", mentionText: "@a @b", highlight: "Hi" });
  });
});

describe("usualSummary", () => {
  const base: Usual = { linkUrl: "", linkLabel: "", linkAt: "bottom", mentionText: "", highlight: "" };

  it("returns nothing when all empty", () => {
    expect(usualSummary(base)).toBe("nothing");
  });

  it("shows linkLabel when linkUrl is set", () => {
    expect(usualSummary({ ...base, linkUrl: "https://x.com", linkLabel: "X" })).toBe("X");
  });

  it("shows link when linkUrl is set but linkLabel is empty", () => {
    expect(usualSummary({ ...base, linkUrl: "https://x.com" })).toBe("link");
  });

  it("counts mentions correctly", () => {
    expect(usualSummary({ ...base, mentionText: "@a" })).toBe("1 mention");
    expect(usualSummary({ ...base, mentionText: "@a @b @c" })).toBe("3 mentions");
  });

  it("shows highlight with curly quotes", () => {
    expect(usualSummary({ ...base, highlight: "Name" })).toBe("Highlight \u201cName\u201d");
  });

  it("joins multiple parts with comma space", () => {
    const result = usualSummary({ ...base, linkUrl: "https://x.com", linkLabel: "X", mentionText: "@a @b", highlight: "Hi" });
    expect(result).toBe("X, 2 mentions, Highlight \u201cHi\u201d");
  });
});

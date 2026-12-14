import { describe, expect, it } from "vitest";
import { sendCaption, copyCaption } from "@/lib/coach/sendCaption";
import { typeableNote } from "@/lib/phone/reelChoices";

describe("sendCaption", () => {
  it("joins caption and hashtags with a blank line", () => {
    expect(sendCaption({ caption: "Hello", hashtags: "#a #b" })).toBe("Hello\n\n#a #b");
  });

  it("only caption gives the caption", () => {
    expect(sendCaption({ caption: "Hello", hashtags: "" })).toBe("Hello");
  });

  it("only hashtags gives the hashtags", () => {
    expect(sendCaption({ caption: "", hashtags: "#a #b" })).toBe("#a #b");
  });

  it("both empty gives empty string", () => {
    expect(sendCaption({ caption: "", hashtags: "" })).toBe("");
  });

  it("replaces curly quotes, en/em dashes and ellipsis with plain equivalents", () => {
    const input = { caption: "\u2018Hi\u2019 \u201Cyo\u201D \u2013 \u2014 \u2026", hashtags: "" };
    expect(sendCaption(input)).toBe("'Hi' \"yo\" - - ...");
  });

  it("removes emoji and accents", () => {
    expect(sendCaption({ caption: "Great \u{1F389} caf\u00E9", hashtags: "" })).toBe("Great caf");
  });

  it("collapses three or more newlines to exactly two", () => {
    expect(sendCaption({ caption: "a\n\n\n\nb", hashtags: "" })).toBe("a\n\nb");
  });

  it("cuts a 3000-character caption to at most 2200 characters", () => {
    const long = "a".repeat(3000);
    const result = sendCaption({ caption: long, hashtags: "" });
    expect(result.length).toBeLessThanOrEqual(2200);
  });

  it("messy mixed input passes typeableNote", () => {
    const result = sendCaption({
      caption: "\u2018Hi\u2019 \u201Cyo\u201D \u2013 \u2014 \u2026 \u{1F389} caf\u00E9\n\n\n\nmore",
      hashtags: "#a #b \u2018tag\u2019",
    });
    expect(typeableNote(result)).toBeNull();
  });
});

describe("copyCaption", () => {
  it("joins caption and hashtags with a blank line", () => {
    expect(copyCaption({ caption: "Hello", hashtags: "#a #b" })).toBe("Hello\n\n#a #b");
  });

  it("only caption gives the caption", () => {
    expect(copyCaption({ caption: "Hello", hashtags: "" })).toBe("Hello");
  });

  it("only hashtags gives the hashtags", () => {
    expect(copyCaption({ caption: "", hashtags: "#a #b" })).toBe("#a #b");
  });

  it("both empty gives empty string", () => {
    expect(copyCaption({ caption: "", hashtags: "" })).toBe("");
  });

  it("trims caption and hashtags", () => {
    expect(copyCaption({ caption: "  Hello  ", hashtags: "  #a #b  " })).toBe("Hello\n\n#a #b");
  });

  it("keeps emoji, accents and curly quotes", () => {
    const input = { caption: "\u2018Hi\u2019 \u{1F389} caf\u00E9", hashtags: "#caf\u00E9" };
    expect(copyCaption(input)).toBe("\u2018Hi\u2019 \u{1F389} caf\u00E9\n\n#caf\u00E9");
  });
});

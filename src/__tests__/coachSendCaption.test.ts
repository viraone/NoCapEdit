import { describe, expect, it } from "vitest";
import { sendCaption, copyCaption, tiktokText } from "@/lib/coach/sendCaption";
import { typeableNote } from "@/lib/phone/reelChoices";
import type { Voice } from "@/lib/coach/postVoice";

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

describe("tiktokText", () => {
  const reviewVoice: Voice = {
    speaker: "review",
    name: "Floppy Cats",
    got: "nothing",
    brand: "Purrified Air",
  };

  it("adds review credit line", () => {
    const result = tiktokText({
      caption: "Hello",
      hashtags: "#a #b",
      voice: reviewVoice,
    });
    expect(result).toBe("Hello\nReview: Floppy Cats\n\n#a #b");
  });

  it("adds paid review credit line", () => {
    const result = tiktokText({
      caption: "Hello",
      hashtags: "#a #b",
      voice: { ...reviewVoice, got: "money" },
    });
    expect(result).toBe("Hello\nReview: Floppy Cats · Paid review\n\n#a #b");
  });

  it("adds gifted product credit line when name is empty", () => {
    const result = tiktokText({
      caption: "Hello",
      hashtags: "#a #b",
      voice: { ...reviewVoice, got: "product", name: "" },
    });
    expect(result).toBe("Hello\nGifted product\n\n#a #b");
  });

  it("no credit line for speaker me", () => {
    const result = tiktokText({
      caption: "Hello",
      hashtags: "#a #b",
      voice: { ...reviewVoice, speaker: "me" },
    });
    expect(result).toBe("Hello\n\n#a #b");
  });

  it("does not duplicate existing credit line", () => {
    const result = tiktokText({
      caption: "Hello\nReview: Floppy Cats",
      hashtags: "#a #b",
      voice: reviewVoice,
    });
    expect(result).toBe("Hello\nReview: Floppy Cats\n\n#a #b");
  });
});

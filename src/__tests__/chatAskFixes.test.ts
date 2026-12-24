import { describe, expect, it } from "vitest";
import {
  asksToMute,
  forbidsCaptions,
  asksPlainWhiteText,
  askedSpeed,
  fixFromAsk,
} from "@/lib/chat/askFixes";

describe("asksToMute", () => {
  it("returns true for mute original video audio completely", () => {
    const text = `- MUTE the original video audio completely (100% muted — remove all power tool and shop noise).`;
    expect(asksToMute(text)).toBe(true);
  });

  it("returns false for add music under the voice", () => {
    const text = `Add music under the voice`;
    expect(asksToMute(text)).toBe(false);
  });

  it("returns false for do not mute the original audio", () => {
    const text = `Do not mute the original audio`;
    expect(asksToMute(text)).toBe(false);
  });
});

describe("forbidsCaptions", () => {
  it("returns true for do not run speech-to-text or generate captions", () => {
    const text = `- Do NOT run speech-to-text or generate captions — there is no voiceover in this footage.`;
    expect(forbidsCaptions(text)).toBe(true);
  });

  it("returns true for NO auto-captions / NO speech transcription", () => {
    const text = `4. TEXT OVERLAYS (NO auto-captions / NO speech transcription):`;
    expect(forbidsCaptions(text)).toBe(true);
  });

  it("returns false for captions small white text at the bottom", () => {
    const text = `Captions: small white text at the bottom`;
    expect(forbidsCaptions(text)).toBe(false);
  });

  it("returns true for No captions please", () => {
    const text = `No captions please`;
    expect(forbidsCaptions(text)).toBe(true);
  });

  it("returns true for don't add captions", () => {
    const text = `don't add captions`;
    expect(forbidsCaptions(text)).toBe(true);
  });

  it("returns false for No emoji in the captions", () => {
    const text = `No emoji in the captions`;
    expect(forbidsCaptions(text)).toBe(false);
  });

  it("returns false for NO center-cropping, captions at the bottom", () => {
    const text = `NO center-cropping, captions at the bottom`;
    expect(forbidsCaptions(text)).toBe(false);
  });
});

describe("asksPlainWhiteText", () => {
  it("returns true for bold white text", () => {
    const text = `Bold white text "How a filter is built"`;
    expect(asksPlainWhiteText(text)).toBe(true);
  });

  it("returns false when banner is present", () => {
    const text = `Bold white text "How a filter is built"\nyellow banner`;
    expect(asksPlainWhiteText(text)).toBe(false);
  });

  it("returns false for white plastic sheet without text", () => {
    const text = `- Vacuum-forming the heated white plastic sheet.`;
    expect(asksPlainWhiteText(text)).toBe(false);
  });
});

describe("askedSpeed", () => {
  it("returns 1.25 for Set playback speed to 1.25x", () => {
    const text = `- Set playback speed to 1.25x.`;
    expect(askedSpeed(text)).toBe(1.25);
  });

  it("returns 1.5 for SPEED: 1.5× throughout", () => {
    const text = `3. SPEED: 1.5× throughout`;
    expect(askedSpeed(text)).toBe(1.5);
  });

  it("returns null for Do not speed it up to 2x", () => {
    const text = `Do not speed it up to 2x`;
    expect(askedSpeed(text)).toBe(null);
  });

  it("returns null for a 2x zoom on the logo", () => {
    const text = `a 2x zoom on the logo`;
    expect(askedSpeed(text)).toBe(null);
  });

  it("returns null for normal speed", () => {
    const text = `normal speed`;
    expect(askedSpeed(text)).toBe(null);
  });
});

describe("fixFromAsk", () => {
  it("returns a new array with empty askText", () => {
    const entries = [{ type: "add_text", words: "hello" }];
    const result = fixFromAsk(entries, "");
    expect(result).not.toBe(entries);
    expect(result).toEqual(entries);
  });

  it("does not mutate input array or objects", () => {
    const entry = { type: "add_text", words: "hello", style: "banner" };
    const entries = [entry];
    const askText = `Clip 1 (0:00-0:10)\nClip 2 (0:10-0:20)\nClip 1: "hello"\nClip 2: "world"\nwhite text`;
    const result = fixFromAsk(entries, askText);
    expect(result).not.toBe(entries);
    expect(result[0]).not.toBe(entry);
    expect(entry.words).toBe("hello");
    expect(entry.style).toBe("banner");
  });

  it("keeps non-object entries as is", () => {
    const entries = [42, "string", null, undefined];
    const result = fixFromAsk(entries, "");
    expect(result).toEqual([42, "string", null, undefined]);
  });

  it("applies exactProducerWords to add_text entries", () => {
    const entries = [{ type: "add_text", words: "hello" }];
    const askText = `Clip 1 (0:00-0:10)\nClip 2 (0:10-0:20)\nClip 1: "hello 🎬"\nClip 2: "world"`;
    const result = fixFromAsk(entries, askText);
    const entry = result[0] as Record<string, unknown>;
    expect(entry.words).toBe("hello 🎬");
  });

  it("sets on_from and on_to for clip label matches", () => {
    const entries = [{ type: "add_text", words: "4. Routing the intake frame", from: 1, to: 2 }];
    const askText = `Clip 4 (1:33-1:37, 1:42-1:46)\nClip 5 (1:46-1:50)\nClip 4: "4. Routing the intake frame"\nClip 5: "other"`;
    const result = fixFromAsk(entries, askText);
    const entry = result[0] as Record<string, unknown>;
    expect(entry.on_from).toBe(93);
    expect(entry.on_to).toBe(106);
    expect(entry.from).toBeUndefined();
    expect(entry.to).toBeUndefined();
  });

  it("sets on_from and on_to from the Clip named on the quoted line", () => {
    const entries = [
      { type: "add_text", words: "SITE.COM", from: "0:00", to: "0:04" },
    ];
    const askText = [
      `- Clip 1 (00:06-00:11): a.`,
      `- Clip 9 (03:23-03:28): b.`,
      `- CTA (during Clip 9 / final 4 seconds): Bold white text "SITE.COM".`,
    ].join("\n");
    const result = fixFromAsk(entries, askText);
    const entry = result[0] as Record<string, unknown>;
    expect(entry.on_from).toBe(203);
    expect(entry.on_to).toBe(208);
    expect(entry.from).toBeUndefined();
    expect(entry.to).toBeUndefined();
  });

  it("marks an add_text small from its quoted line and keeps from and to", () => {
    const entries = [
      { type: "add_text", words: "Hook", from: "0:00", to: "0:04" },
    ];
    const askText = `- Hook (first 4 seconds): Bold white text "Hook" (medium-small).`;
    const result = fixFromAsk(entries, askText);
    expect(result[0]).toEqual({
      type: "add_text",
      words: "Hook",
      from: "0:00",
      to: "0:04",
      size: "small",
    });
  });

  it("adds piece_volume when mute is asked and none exists", () => {
    const entries = [{ type: "add_text", words: "test" }];
    const askText = `- MUTE the original video audio completely (100% muted — remove all power tool and shop noise).`;
    const result = fixFromAsk(entries, askText);
    expect(result).toHaveLength(2);
    expect(result[1]).toEqual({ type: "piece_volume", percent: 0 });
  });

  it("does not add piece_volume when one already exists", () => {
    const entries = [{ type: "piece_volume", percent: 50 }];
    const askText = `- MUTE the original video audio completely (100% muted — remove all power tool and shop noise).`;
    const result = fixFromAsk(entries, askText);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ type: "piece_volume", percent: 50 });
  });

  it("removes make_captions when captions are forbidden", () => {
    const entries = [
      { type: "add_text", words: "test" },
      { type: "make_captions" },
    ];
    const askText = `- Do NOT run speech-to-text or generate captions — there is no voiceover in this footage.`;
    const result = fixFromAsk(entries, askText);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ type: "add_text", words: "test" });
  });

  it("changes banner style to title for plain white text", () => {
    const entries = [{ type: "add_text", words: "test", style: "banner" }];
    const askText = `Bold white text "test"`;
    const result = fixFromAsk(entries, askText);
    expect(result[0]).toEqual({ type: "add_text", words: "test", style: "title" });
  });

  it("preserves identity for unchanged entries and copies changed ones", () => {
    const unchanged = { type: "other", data: 1 };
    const changed = { type: "add_text", words: "test", style: "banner" };
    const entries = [unchanged, changed];
    const askText = `Bold white text "test"`;
    const result = fixFromAsk(entries, askText);
    expect(result[0]).toBe(unchanged);
    expect(result[1]).not.toBe(changed);
    expect(result[1]).toEqual({ type: "add_text", words: "test", style: "title" });
  });

  it("adds speed entry when askedSpeed gives a number and none exists", () => {
    const entries = [{ type: "add_text", words: "test" }];
    const askText = `- Set playback speed to 1.25x.`;
    const result = fixFromAsk(entries, askText);
    expect(result).toHaveLength(2);
    expect(result[1]).toEqual({ type: "speed", speed: 1.25 });
  });

  it("does not add speed entry when one already exists", () => {
    const entries = [{ type: "speed", speed: 2 }];
    const askText = `- Set playback speed to 1.25x.`;
    const result = fixFromAsk(entries, askText);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ type: "speed", speed: 2 });
  });

  it("handles combined ask with clips, mute, and white text", () => {
    const entries = [
      { type: "add_text", words: "Clip A Label", from: 0, to: 5 },
      { type: "add_text", words: "Clip B Label", from: 5, to: 10 },
      { type: "make_captions" },
      { type: "add_text", words: "Overlay", style: "banner" },
    ];
    const askText = [
      `Clip 1 (0:00-0:05)`,
      `Clip 2 (0:05-0:10)`,
      `Clip 1: "Clip A Label"`,
      `Clip 2: "Clip B Label"`,
      `- MUTE the original video audio completely (100% muted — remove all power tool and shop noise).`,
      `Do NOT run speech-to-text or generate captions`,
      `Bold white text "Overlay"`,
    ].join("\n");
    const result = fixFromAsk(entries, askText);
    expect(result).toHaveLength(4);
    const entry0 = result[0] as Record<string, unknown>;
    expect(entry0.on_from).toBe(0);
    expect(entry0.on_to).toBe(5);
    expect(entry0.from).toBeUndefined();
    expect(entry0.to).toBeUndefined();
    const entry1 = result[1] as Record<string, unknown>;
    expect(entry1.on_from).toBe(5);
    expect(entry1.on_to).toBe(10);
    expect(entry1.from).toBeUndefined();
    expect(entry1.to).toBeUndefined();
    const entry2 = result[2] as Record<string, unknown>;
    expect(entry2.style).toBe("title");
    expect(result[3]).toEqual({ type: "piece_volume", percent: 0 });
  });
});

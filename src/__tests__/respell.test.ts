import { describe, it, expect } from "vitest";
import { respell } from "@/lib/chat/respell";

describe("respell", () => {
  it("replaces within a single cue with words", () => {
    const cues = [
      {
        text: "the purified air works.",
        words: [
          { text: "the" },
          { text: "purified" },
          { text: "air" },
          { text: "works." },
        ],
      },
    ];
    const result = respell(cues, "purified air", "Purrified Air");
    expect(result).toBe(1);
    expect(cues[0].text).toBe("the Purrified Air works.");
  });

  it("replaces across two cues", () => {
    const cues = [
      {
        text: "but the purified",
        words: [{ text: "but" }, { text: "the" }, { text: "purified" }],
      },
      {
        text: "air completely",
        words: [{ text: "air" }, { text: "completely" }],
      },
    ];
    const result = respell(cues, "purified air", "Purrified Air");
    expect(result).toBe(1);
    expect(cues[0].text).toBe("but the Purrified");
    expect(cues[1].text).toBe("Air completely");
  });

  it("replaces multiple occurrences in a cue without words", () => {
    const cues = [{ text: "Purified air, again purified air" }];
    const result = respell(cues, "purified air", "Purrified Air");
    expect(result).toBe(2);
    expect(cues[0].text).toBe("Purrified Air, again Purrified Air");
  });

  it("returns 0 when word counts differ", () => {
    const cues = [{ text: "the purified air works." }];
    const result = respell(cues, "purified air", "Purrified");
    expect(result).toBe(0);
    expect(cues[0].text).toBe("the purified air works.");
  });

  it("returns 0 when already spelled correctly", () => {
    const cues = [{ text: "Purrified Air" }];
    const result = respell(cues, "purified air", "Purrified Air");
    expect(result).toBe(0);
    expect(cues[0].text).toBe("Purrified Air");
  });
});

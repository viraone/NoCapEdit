import { describe, expect, it } from "vitest";
import type { CaptionCue } from "@/lib/models/project";
import { oneWordCues, trailerOverlays, endCardOverlays, type TrailerPiece } from "@/lib/recap/trailerDressing";

function cue(start: number, end: number, text: string, words?: { text: string; start: number; end: number }[]): CaptionCue {
  return { id: `c${start}`, start, end, text, words };
}

describe("oneWordCues", () => {
  it("gives one cue per word for a cue with words", () => {
    const cues = [cue(0, 1, "hello world", [
      { text: "hello", start: 0, end: 0.4 },
      { text: "world", start: 0.5, end: 1 },
    ])];
    const out = oneWordCues(cues);
    expect(out.map((c) => c.text)).toEqual(["hello", "world"]);
    expect(out.every((c) => c.words?.length === 1)).toBe(true);
  });

  it("gives one cue per word for a cue without words, in order", () => {
    const cues = [cue(0, 3, "a b c")];
    const out = oneWordCues(cues);
    expect(out.map((c) => c.text)).toEqual(["a", "b", "c"]);
    expect(out[0].start).toBeLessThan(out[1].start);
    expect(out[1].start).toBeLessThan(out[2].start);
  });

  it("returns [] for no cues", () => {
    expect(oneWordCues([])).toEqual([]);
  });
});

describe("trailerOverlays", () => {
  it("joins names across neighbouring pieces", () => {
    const pieces: TrailerPiece[] = [
      { start: 0, end: 1, name: "Alice" },
      { start: 1, end: 2, name: "Alice" },
      { start: 2, end: 3, name: "Bob" },
    ];
    const out = trailerOverlays(pieces, "");
    expect(out).toHaveLength(2);
    expect(out[0].text).toBe("Alice");
    expect(out[0].start).toBe(0);
    expect(out[0].end).toBe(2);
    expect(out[1].text).toBe("Bob");
  });

  it("empty names give no tag", () => {
    const pieces: TrailerPiece[] = [{ start: 0, end: 1, name: "  " }];
    expect(trailerOverlays(pieces, "")).toHaveLength(0);
  });

  it("closing line spans the last piece", () => {
    const pieces: TrailerPiece[] = [
      { start: 0, end: 1, name: "Alice" },
      { start: 1, end: 2, name: "Bob" },
    ];
    const out = trailerOverlays(pieces, "  The End  ");
    const closing = out[out.length - 1];
    expect(closing.text).toBe("The End");
    expect(closing.start).toBe(1);
    expect(closing.end).toBe(2);
  });

  it("blank closing adds nothing", () => {
    const pieces: TrailerPiece[] = [{ start: 0, end: 1, name: "Alice" }];
    expect(trailerOverlays(pieces, "   ")).toHaveLength(1);
  });

  it("puts hook words near the top for the first three seconds", () => {
    const pieces: TrailerPiece[] = [
      { start: 0, end: 10, name: "Alice" },
      { start: 10, end: 20, name: "Bob" },
    ];
    const out = trailerOverlays(pieces, "The End", "Wait for it");
    const hook = out[0];
    expect(hook.text).toBe("Wait for it");
    expect(hook.start).toBe(0);
    expect(hook.end).toBe(3);
    // Above the name tags (0.62) and captions (0.72), below the top edge.
    expect(hook.y).toBeLessThan(0.5);
    expect(hook.fontSize).toBeGreaterThan(0.026);
    expect(hook.y).not.toBe(out[1].y);
    expect(out[out.length - 1].text).toBe("The End");
  });

  it("ends the hook at the trailer's end when it is shorter than three seconds", () => {
    const pieces: TrailerPiece[] = [{ start: 0, end: 1.2, name: "" }];
    const out = trailerOverlays(pieces, "", "Short one");
    expect(out).toHaveLength(1);
    expect(out[0].end).toBeCloseTo(1.2, 3);
  });

  it("blank hook words add nothing", () => {
    const pieces: TrailerPiece[] = [{ start: 0, end: 4, name: "" }];
    expect(trailerOverlays(pieces, "", "   ")).toHaveLength(0);
  });

  it("punchy mode adjusts sizes and backgrounds", () => {
    const pieces: TrailerPiece[] = [
      { start: 0, end: 10, name: "Alice" },
      { start: 10, end: 20, name: "Bob" },
    ];
    const out = trailerOverlays(pieces, "The End", "Wait for it", true);
    
    const hook = out[0];
    expect(hook.text).toBe("Wait for it");
    expect(hook.fontSize).toBe(0.048);
    expect(hook.y).toBe(0.2);
    expect(hook.background).toBe("#000000");

    const nameTag = out[1];
    expect(nameTag.text).toBe("Alice");
    expect(nameTag.fontSize).toBe(0.036);

    const closing = out[out.length - 1];
    expect(closing.text).toBe("The End");
    expect(closing.fontSize).toBe(0.036);
    expect(closing.background).toBe("#000000");
  });
});

describe("endCardOverlays", () => {
  it("returns one overlay when details are empty", () => {
    const out = endCardOverlays(10, 15, "Headline", "   ");
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe("Headline");
    expect(out[0].y).toBe(0.4);
    expect(out[0].fontSize).toBe(0.06);
  });

  it("returns two overlays when details are present", () => {
    const out = endCardOverlays(10, 15, "Headline", "Details");
    expect(out).toHaveLength(2);
    expect(out[0].text).toBe("Headline");
    expect(out[1].text).toBe("Details");
    expect(out[1].y).toBe(0.64);
    expect(out[1].fontSize).toBe(0.042);
    expect(out[1].color).toBe("#fde047");
  });

  it("uses default headline when empty", () => {
    const out = endCardOverlays(10, 15, "   ", "Details");
    expect(out[0].text).toBe("Follow for the next show");
  });

  it("applies style to headline and font to details", () => {
    const out = endCardOverlays(10, 15, "Headline", "Details", "marquee");
    expect(out[0].fontFamily).toBe("bangers");
    expect(out[0].background).toBe("#ffde00");
    expect(out[1].fontFamily).toBe("bangers");
    expect(out[1].color).toBe("#fde047");
  });

  it("plain style matches no style", () => {
    const withPlain = endCardOverlays(10, 15, "Headline", "Details", "plain");
    const without = endCardOverlays(10, 15, "Headline", "Details");
    expect(withPlain[0].fontFamily).toBe(without[0].fontFamily);
    expect(withPlain[0].color).toBe(without[0].color);
    expect(withPlain[0].background).toBe(without[0].background);
    expect(withPlain[0].fontSize).toBe(without[0].fontSize);
    expect(withPlain[1].fontFamily).toBe(without[1].fontFamily);
    expect(withPlain[1].color).toBe(without[1].color);
    expect(withPlain[1].background).toBe(without[1].background);
    expect(withPlain[1].fontSize).toBe(without[1].fontSize);
  });

  it("bold style applies wordStyle and uppercase to hook overlay", () => {
    const pieces: TrailerPiece[] = [
      { start: 0, end: 10, name: "Alice" },
      { start: 10, end: 20, name: "Bob" },
    ];
    const out = trailerOverlays(pieces, "The End", "Wait for it", false, "bold");
    const hook = out[0];
    expect(hook.fontFamily).toBe("montserrat");
    expect(hook.color).toBe("#ffffff");
    expect(hook.background).toBeNull();
    expect(hook.wordStyle).toBe("shadow-hard-white");
    expect(hook.uppercase).toBe(true);
  });

  it("bold style applies wordStyle and uppercase to end card headline", () => {
    const out = endCardOverlays(10, 15, "Headline", "Details", "bold");
    expect(out[0].wordStyle).toBe("shadow-hard-white");
    expect(out[0].uppercase).toBe(true);
  });

  it("marquee style does not set wordStyle or uppercase", () => {
    const pieces: TrailerPiece[] = [
      { start: 0, end: 10, name: "Alice" },
      { start: 10, end: 20, name: "Bob" },
    ];
    const out = trailerOverlays(pieces, "The End", "Wait for it", false, "marquee");
    const hook = out[0];
    expect(hook.wordStyle).toBeUndefined();
    expect(hook.uppercase).toBeUndefined();

    const endOut = endCardOverlays(10, 15, "Headline", "Details", "marquee");
    expect(endOut[0].wordStyle).toBeUndefined();
    expect(endOut[0].uppercase).toBeUndefined();
  });
});

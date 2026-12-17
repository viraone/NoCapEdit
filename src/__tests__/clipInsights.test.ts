import { describe, it, expect } from "vitest";
import { uncaptionedWords, clipEdges, summarizeLevels, clipOwnLevels } from "@/lib/edit/clipInsights";

describe("uncaptionedWords", () => {
  it("returns words whose midpoint is outside any cue, within the window", () => {
    const words = [
      { text: "any", start: 51.5, end: 51.76 },
      { text: "equal.", start: 52.04, end: 52.2 },
      { text: "This", start: 52.6, end: 52.7 },
    ];
    const cues = [{ id: "q", start: 51.0, end: 51.784, text: "to have any" }];
    const res = uncaptionedWords(words, cues, 51.78, 52.89);
    expect(res.map((w) => w.text)).toEqual(["equal.", "This"]);
  });

  it("does not return a word covered by a cue", () => {
    const words = [{ text: "hello", start: 1.0, end: 1.4 }];
    const cues = [{ id: "q", start: 0.9, end: 1.5, text: "hello" }];
    const res = uncaptionedWords(words, cues, 0.0, 2.0);
    expect(res).toEqual([]);
  });
});

describe("clipEdges", () => {
  it("detects cutAtStart and cutAtEnd", () => {
    const words = [
      { text: "seem", start: 51.7, end: 51.9 },
      { text: "tail", start: 52.8, end: 53.0 },
    ];
    const res = clipEdges(words, 51.78, 52.89);
    expect(res.cutAtStart?.text).toBe("seem");
    expect(res.cutAtEnd?.text).toBe("tail");
  });

  it("returns nulls when no straddling words", () => {
    const words = [{ text: "mid", start: 52.0, end: 52.5 }];
    const res = clipEdges(words, 51.78, 52.89);
    expect(res.cutAtStart).toBeNull();
    expect(res.cutAtEnd).toBeNull();
  });

  it("ignores a straddle of only 0.01s on one side", () => {
    const words = [{ text: "tiny", start: 51.77, end: 51.9 }];
    const res = clipEdges(words, 51.78, 52.89);
    expect(res.cutAtStart).toBeNull();
  });

  it("startsMidSentence true when previous word has no period", () => {
    const words = [
      { text: "any", start: 51.0, end: 51.5 },
      { text: "equal.", start: 52.0, end: 52.5 },
    ];
    const res = clipEdges(words, 51.78, 52.89);
    expect(res.startsMidSentence).toBe(true);
  });

  it("startsMidSentence false when previous word ends with period", () => {
    const words = [
      { text: "done.", start: 51.0, end: 51.5 },
      { text: "equal.", start: 52.0, end: 52.5 },
    ];
    const res = clipEdges(words, 51.78, 52.89);
    expect(res.startsMidSentence).toBe(false);
  });

  it("endsMidSentence false when last word ends with period", () => {
    const words = [{ text: "equal.", start: 52.0, end: 52.5 }];
    const res = clipEdges(words, 51.78, 52.89);
    expect(res.endsMidSentence).toBe(false);
  });

  it("endsMidSentence true when last word has no period", () => {
    const words = [{ text: "equal", start: 52.0, end: 52.5 }];
    const res = clipEdges(words, 51.78, 52.89);
    expect(res.endsMidSentence).toBe(true);
  });

  it("closing quote after period counts as sentence end", () => {
    const words = [{ text: '"done."', start: 52.0, end: 52.5 }];
    const res = clipEdges(words, 51.78, 52.89);
    expect(res.endsMidSentence).toBe(false);
  });

  it("null cases when no words inside", () => {
    const words = [{ text: "outside", start: 50.0, end: 50.5 }];
    const res = clipEdges(words, 51.78, 52.89);
    expect(res.startsMidSentence).toBeNull();
    expect(res.endsMidSentence).toBeNull();
  });

  it("startsMidSentence null when no word before first inside", () => {
    const words = [{ text: "first", start: 52.0, end: 52.5 }];
    const res = clipEdges(words, 51.78, 52.89);
    expect(res.startsMidSentence).toBeNull();
  });
});

describe("summarizeLevels", () => {
  it("detects silent", () => {
    const res = summarizeLevels([0, 0.01, 0.02]);
    expect(res.silent).toBe(true);
    expect(res.peak).toBe(0.02);
  });

  it("detects not silent and mean", () => {
    const res = summarizeLevels([0.5, 0.1]);
    expect(res.silent).toBe(false);
    expect(res.mean).toBeCloseTo(0.3);
  });

  it("empty array", () => {
    const res = summarizeLevels([]);
    expect(res.peak).toBe(0);
    expect(res.mean).toBe(0);
    expect(res.silent).toBe(true);
  });
});

describe("clipOwnLevels", () => {
  it("maps peaks to bins", () => {
    const peaks = new Uint8Array(20);
    peaks[5] = 255;
    const res = clipOwnLevels(peaks, 10, 0, 2, 4);
    expect(res).toEqual([0, 1, 0, 0]);
  });

  it("single bin", () => {
    const peaks = new Uint8Array(20);
    peaks[5] = 255;
    const res = clipOwnLevels(peaks, 10, 0.5, 1.0, 1);
    expect(res).toEqual([1]);
  });

  it("bins 0 returns empty", () => {
    const peaks = new Uint8Array(20);
    const res = clipOwnLevels(peaks, 10, 0, 2, 0);
    expect(res).toEqual([]);
  });
});

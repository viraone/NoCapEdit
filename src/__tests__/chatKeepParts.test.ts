import { describe, expect, it } from "vitest";
import {
  sentenceList,
  spansForPicks,
  planKeepParts,
  type PartSentence,
} from "@/lib/chat/keepParts";
import type { SpokenWord } from "@/lib/chat/transcriptCuts";

function word(text: string, start: number, end: number): SpokenWord {
  return { text, norm: text.toLowerCase(), start, end };
}

describe("sentenceList", () => {
  it("groups words into sentences by punctuation and gaps", () => {
    const words: SpokenWord[] = [
      word("This", 0.4, 0.6),
      word("is", 0.6, 0.8),
      word("bad.", 0.8, 1.0),
      word("We", 1.4, 1.6),
      word("go", 1.6, 1.8),
      word("later", 4.0, 4.3),
    ];
    const result = sentenceList(words);
    expect(result).toEqual([
      { n: 1, start: 0.4, end: 1.0, text: "This is bad." },
      { n: 2, start: 1.4, end: 1.8, text: "We go" },
      { n: 3, start: 4.0, end: 4.3, text: "later" },
    ]);
  });

  it("returns empty array for no words", () => {
    expect(sentenceList([])).toEqual([]);
  });

  it("ends sentence on closing quote after punctuation", () => {
    const words: SpokenWord[] = [
      word("Hello", 0.0, 0.5),
      word("world.”", 0.5, 1.0),
      word("Next", 1.2, 1.5),
    ];
    const result = sentenceList(words);
    expect(result.length).toBe(2);
    expect(result[0].text).toBe("Hello world.”");
    expect(result[1].text).toBe("Next");
  });
});

describe("spansForPicks", () => {
  const sentences: PartSentence[] = [
    { n: 1, start: 0.4, end: 7.9, text: "s1" },
    { n: 2, start: 8.3, end: 11.0, text: "s2" },
    { n: 3, start: 11.6, end: 20.0, text: "s3" },
    { n: 4, start: 50.6, end: 54.7, text: "s4" },
    { n: 5, start: 55.1, end: 64.7, text: "s5" },
  ];
  const total = 117.5;

  it("computes from/to for middle sentence", () => {
    const { lengths } = spansForPicks(sentences, [{ part: 1, first: 2, last: 2 }], total);
    expect(lengths.length).toBe(1);
    expect(lengths[0].from).toBeCloseTo(8.15, 2);
    expect(lengths[0].to).toBeCloseTo(11.25, 2);
    expect(lengths[0].seconds).toBeCloseTo(3.1, 2);
  });

  it("computes from/to for last sentence", () => {
    const { lengths } = spansForPicks(sentences, [{ part: 2, first: 4, last: 5 }], total);
    expect(lengths.length).toBe(1);
    expect(lengths[0].from).toBeCloseTo(50.45, 2);
    expect(lengths[0].to).toBeCloseTo(64.95, 2);
    expect(lengths[0].seconds).toBeCloseTo(14.5, 2);
  });

  it("computes from/to for first sentence", () => {
    const { lengths } = spansForPicks(sentences, [{ part: 1, first: 1, last: 1 }], total);
    expect(lengths.length).toBe(1);
    expect(lengths[0].from).toBeCloseTo(0.25, 2);
    expect(lengths[0].to).toBeCloseTo(8.1, 2);
  });

  it("merges overlapping spans", () => {
    const picks = [
      { part: 1, first: 4, last: 4 },
      { part: 2, first: 5, last: 5 },
    ];
    const { spans, lengths } = spansForPicks(sentences, picks, total);
    expect(lengths.length).toBe(2);
    expect(lengths[0].from).toBeCloseTo(50.45, 2);
    expect(lengths[0].to).toBeCloseTo(54.9, 2);
    expect(lengths[1].from).toBeCloseTo(54.95, 2);
    expect(lengths[1].to).toBeCloseTo(64.95, 2);
    expect(spans.length).toBe(1);
    expect(spans[0].from).toBeCloseTo(50.45, 2);
    expect(spans[0].to).toBeCloseTo(64.95, 2);
  });

  it("sorts spans by from", () => {
    const picks = [
      { part: 2, first: 4, last: 5 },
      { part: 1, first: 2, last: 2 },
    ];
    const { spans } = spansForPicks(sentences, picks, total);
    expect(spans.length).toBe(2);
    expect(spans[0].from).toBeCloseTo(8.15, 2);
    expect(spans[0].to).toBeCloseTo(11.25, 2);
    expect(spans[1].from).toBeCloseTo(50.45, 2);
    expect(spans[1].to).toBeCloseTo(64.95, 2);
  });

  it("skips invalid picks", () => {
    const picks = [
      { part: 1, first: 0, last: 2 },
      { part: 1, first: 3, last: 2 },
      { part: 1, first: 2, last: 9 },
    ];
    const { lengths, spans } = spansForPicks(sentences, picks, total);
    expect(lengths.length).toBe(0);
    expect(spans.length).toBe(0);
  });
});

describe("planKeepParts", () => {
  it("returns change for normal entry", () => {
    const result = planKeepParts({ parts: ["intro", "outro"] });
    expect(result).toHaveProperty("change");
    const change = (result as { change: { parts: string[]; summary: string } }).change;
    expect(change.parts).toEqual(["intro", "outro"]);
    expect(change.summary).toContain("intro");
    expect(change.summary).toContain("outro");
  });

  it("refuses when parts missing", () => {
    const result = planKeepParts({});
    expect(result).toEqual({ refused: "Say which parts to keep." });
  });

  it("carries leave_out and asked_length", () => {
    const result = planKeepParts({
      parts: ["a"],
      leave_out: ["b"],
      asked_length: 30,
    });
    expect(result).toHaveProperty("change");
    const change = (result as { change: { leaveOut: string[]; target?: number } }).change;
    expect(change.leaveOut).toEqual(["b"]);
    expect(change.target).toBe(30);
  });

  it("no target when asked_length out of range", () => {
    const result = planKeepParts({ parts: ["a"], asked_length: 2 });
    expect(result).toHaveProperty("change");
    const change = (result as { change: { target?: number } }).change;
    expect(change.target).toBeUndefined();
  });
});

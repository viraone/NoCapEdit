import { describe, it, expect } from "vitest";
import { planAdd, wantsAdd, ReelPiece } from "@/lib/coach/addPlan";
import { SourceWord } from "@/lib/coach/findQuote";

const SENTENCE =
  "This purifier really works well. Honestly I just propped it on the side. I was very surprised by the results. Overall it has no equal today okay";

function makeWords(sentence: string): SourceWord[] {
  const parts = sentence.split(/\s+/);
  return parts.map((text, i) => ({
    text,
    start: i * 0.4,
    end: (i + 1) * 0.4,
  }));
}

const words = makeWords(SENTENCE);
const pieces: ReelPiece[] = [
  { start: 0, end: 2, inPoint: 0, outPoint: 2 },
  { start: 2, end: 4.4, inPoint: 8, outPoint: 10.4 },
];
const videoSeconds = 10.4;

describe("planAdd", () => {
  it("case 1: add with at time", () => {
    const res = planAdd(
      'Add "Honestly I just propped it on the side." at 0:02',
      words,
      pieces,
      videoSeconds
    );
    if (!res.ok) throw new Error(res.why);
    expect(res.at).toBe(2);
    expect(res.text.startsWith("Honestly")).toBe(true);
    expect(res.text.endsWith("side.")).toBe(true);
    expect(res.after).toBe("purifier really works well.");
    expect(res.missing).toEqual([]);
    expect(res.price).toBe(false);
  });

  it("case 2: two quotes one stretch", () => {
    const res = planAdd(
      'Add "Honestly I just propped it on the side." and "I was very surprised by the results."',
      words,
      pieces,
      videoSeconds
    );
    if (!res.ok) throw new Error(res.why);
    expect(res.text.includes("Honestly")).toBe(true);
    expect(res.text.includes("results.")).toBe(true);
    expect(res.words.length).toBe(15);
  });

  it("case 3: nested quote same as case 1", () => {
    const res = planAdd(
      'Add "Honestly I just propped..." and "Honestly I just propped it on the side." at 0:02',
      words,
      pieces,
      videoSeconds
    );
    if (!res.ok) throw new Error(res.why);
    expect(res.at).toBe(2);
    expect(res.text.startsWith("Honestly")).toBe(true);
    expect(res.text.endsWith("side.")).toBe(true);
    expect(res.after).toBe("purifier really works well.");
  });

  it("case 4: missing quote", () => {
    const res = planAdd(
      'Add "Honestly I just propped it on the side." and "where do I put it?"',
      words,
      pieces,
      videoSeconds
    );
    if (!res.ok) throw new Error(res.why);
    expect(res.missing).toContain("where do I put it?");
  });

  it("case 5: after and then positioning", () => {
    const res1 = planAdd(
      'After "This purifier really works well." add "I was very surprised by the results."',
      words,
      pieces,
      videoSeconds
    );
    if (!res1.ok) throw new Error(res1.why);
    expect(res1.at).toBe(2);

    const res2 = planAdd(
      '"I was very surprised by the results." then "Overall it has no equal"',
      words,
      pieces,
      videoSeconds
    );
    if (!res2.ok) throw new Error(res2.why);
    expect(res2.at).toBe(2);
  });

  it("case 6: default at, end, start", () => {
    const res1 = planAdd(
      '"I was very surprised by the results."',
      words,
      pieces,
      videoSeconds
    );
    if (!res1.ok) throw new Error(res1.why);
    expect(res1.at).toBe(4.4);

    const res2 = planAdd(
      '"I was very surprised by the results." at the end',
      words,
      pieces,
      videoSeconds
    );
    if (!res2.ok) throw new Error(res2.why);
    expect(res2.at).toBe(4.4);

    const res3 = planAdd(
      '"I was very surprised by the results." at the start',
      words,
      pieces,
      videoSeconds
    );
    if (!res3.ok) throw new Error(res3.why);
    expect(res3.at).toBe(0);
  });

  it("case 7: error cases", () => {
    const r1 = planAdd(
      'Add "This purifier really works well."',
      words,
      pieces,
      videoSeconds
    );
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.why).toBe("Those lines are already in your reel.");

    const r2 = planAdd('Add "where do I put it?"', words, pieces, videoSeconds);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.why.startsWith("I could not find those words in your video:")).toBe(true);

    const r3 = planAdd("hello", words, pieces, videoSeconds);
    expect(r3.ok).toBe(false);
    if (!r3.ok) expect(r3.why.includes("Quote the line")).toBe(true);
  });

  it("case 8: time range", () => {
    const res1 = planAdd("add 0:02 to 0:04 at the end", words, pieces, videoSeconds);
    if (!res1.ok) throw new Error(res1.why);
    expect(res1.start).toBe(2);
    expect(res1.end).toBe(4);
    expect(res1.at).toBe(4.4);

    const res2 = planAdd("add 0:02 to 5:00", words, pieces, videoSeconds);
    if (!res2.ok) throw new Error(res2.why);
    expect(res2.end).toBe(10.4);
  });

  it("case 9: start and end bounds", () => {
    const res = planAdd(
      'Add "Honestly I just propped it on the side." at 0:02',
      words,
      pieces,
      videoSeconds
    );
    if (!res.ok) throw new Error(res.why);
    expect(res.start).toBeCloseTo(2);
    expect(res.end).toBeLessThanOrEqual(5.181);
  });

  it("case 10: price detection", () => {
    const priceWords = makeWords("This costs $139 today");
    const pricePieces: ReelPiece[] = [{ start: 0, end: 0.4, inPoint: 0, outPoint: 0.4 }];
    const res = planAdd('Add "costs $139 today"', priceWords, pricePieces, 10);
    if (!res.ok) throw new Error(res.why);
    expect(res.price).toBe(true);
  });

  it("case 11: no at time defaults to reel end", () => {
    const res = planAdd(
      'Put "Honestly I just propped it on the side." in. See what 0:01 to 0:03 looks like.',
      words,
      pieces,
      videoSeconds
    );
    if (!res.ok) throw new Error(res.why);
    expect(res.at).toBe(4.4);
  });

  it("case 12: after includes last word when end time exceeds outPoint", () => {
    const w: SourceWord[] = [
      { text: "from", start: 48.6, end: 48.9 },
      { text: "your", start: 48.9, end: 49.1 },
      { text: "cat's", start: 49.1, end: 49.5 },
      { text: "litter", start: 49.5, end: 49.9 },
      { text: "box.", start: 49.9, end: 50.3 },
      { text: "new", start: 61.0, end: 61.5 },
      { text: "line", start: 61.5, end: 62.0 },
      { text: "here", start: 62.0, end: 62.5 },
    ];
    const p: ReelPiece[] = [{ start: 0, end: 7.49, inPoint: 42.69, outPoint: 50.18 }];
    const res = planAdd('Add "new line here" at the end', w, p, 70);
    if (!res.ok) throw new Error(res.why);
    expect(res.after).toBe("your cat's litter box.");
  });
});

describe("wantsAdd", () => {
  it("question with quoted line is false", () => {
    expect(wantsAdd('Is the line "this is so good for cats" strong?')).toBe(false);
  });

  it("add with quoted line is true", () => {
    expect(wantsAdd('Add "this is so good for cats" at the end')).toBe(true);
  });

  it("question with add keyword is true", () => {
    expect(wantsAdd('Can you add "this is so good" after the first line?')).toBe(true);
  });

  it("where it goes is true", () => {
    expect(wantsAdd('She says "I was surprised. Would it work?" New: "Honestly, I just propped it" Where it goes: at 0:21 in your reel')).toBe(true);
  });

  it("new line with no question is true", () => {
    expect(wantsAdd('New: "Honestly, I just propped it on the side"')).toBe(true);
  });

  it("curly quote question is false", () => {
    expect(wantsAdd('What do you think of “I was very surprised” as an opening?')).toBe(false);
  });
});

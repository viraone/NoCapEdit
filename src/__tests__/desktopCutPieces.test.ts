import { describe, it, expect } from "vitest";
import { clauseLines, lineFlags } from "../../desktop/lib/cutPieces.mjs";

function makeWords(text: string, start = 0, dur = 0.3) {
  const words = text.split(/\s+/).filter(Boolean);
  return words.map((w, i) => ({
    text: w,
    start: start + i * dur,
    end: start + (i + 1) * dur,
  }));
}

describe("clauseLines", () => {
  it("splits a sentence with ', but ' into two pieces", () => {
    const lines = [{ start: 0, end: 10, text: "My next tip is about odor, but this is going to be about litter." }];
    const result = clauseLines(lines);
    expect(result.length).toBe(2);
    expect(result[1].text).toBe("this is going to be about litter.");
    expect(result[1].wholeStart).toBe(false);
    expect(result[1].start).toBeGreaterThan(4);
    expect(result[1].start).toBeLessThan(6);
    expect(result[1].end).toBe(10);
  });

  it("keeps a sentence without ', but ' as one piece", () => {
    const lines = [{ start: 0, end: 5, text: "This is a simple sentence." }];
    const result = clauseLines(lines);
    expect(result.length).toBe(1);
    expect(result[0].wholeStart).toBe(true);
    expect(result[0].wholeEnd).toBe(true);
  });

  it("does not split when one side has fewer than 4 words", () => {
    const lines = [{ start: 0, end: 5, text: "I like it, but not much." }];
    const result = clauseLines(lines);
    expect(result.length).toBe(1);
  });

  it("splits on the comma of the ', but ' match, not the first comma", () => {
    const lines = [{ start: 0, end: 10, text: "Well, I tried it for a week, but the smell was still there today." }];
    const result = clauseLines(lines);
    expect(result.length).toBe(2);
    expect(result[0].text).toBe("Well, I tried it for a week,");
  });

  it("trims tail phrase and adjusts times when words are present", () => {
    const text = "So the purified air is a bit different from the other ones on this list.";
    const words = makeWords(text);
    const lines = [{ start: 0, end: words[words.length - 1].end, text, words }];
    const result = clauseLines(lines);
    expect(result.length).toBe(1);
    expect(result[0].text).toBe("The purified air is a bit different.");
    const theWord = words.find(w => w.text.toLowerCase() === "the");
    const diffWord = words.find(w => w.text.toLowerCase().startsWith("different"));
    expect(result[0].start).toBe(theWord!.start);
    expect(result[0].end).toBe(diffWord!.end);
  });

  it("does not trim when no tail phrase matches", () => {
    const text = "My next recommendation on this list is a fan.";
    const words = makeWords(text);
    const lines = [{ start: 0, end: words[words.length - 1].end, text, words }];
    const result = clauseLines(lines);
    expect(result.length).toBe(1);
    expect(result[0].text).toBe(text);
  });

  it("splits ', but ' sentence into two clauses with words present", () => {
    const text = "My next tip is about odor, but this is going to be about litter.";
    const words = makeWords(text);
    const lines = [{ start: 0, end: words[words.length - 1].end, text, words }];
    const result = clauseLines(lines);
    expect(result.length).toBe(2);
    expect(result[1].afterBut).toBe(true);
    expect(result[1].wholeStart).toBe(false);
    expect(result[0].start).toBe(words[0].start);
    expect(result[1].start).toBeGreaterThan(result[0].end);
  });

  it("does not throw on whitespace-only text with word entries", () => {
    const lines = [{ start: 0, end: 1, text: "   ", words: [{ text: "um", start: 0, end: 1 }] }];
    expect(() => clauseLines(lines)).not.toThrow();
  });
});

describe("lineFlags", () => {
  it("flags claim true and false", () => {
    expect(lineFlags("This is the best product").claim).toBe(true);
    expect(lineFlags("This is a normal sentence").claim).toBe(false);
  });

  it("flags price true and false", () => {
    expect(lineFlags("It costs $10").price).toBe(true);
    expect(lineFlags("It costs nothing").price).toBe(false);
  });

  it("flags leansBack true and false", () => {
    expect(lineFlags("Next, we see the cat").leansBack).toBe(true);
    expect(lineFlags("The cat is sleeping").leansBack).toBe(false);
    expect(lineFlags("It works well").leansBack).toBe(true);
    expect(lineFlags("This works well").leansBack).toBe(false);
  });

  it("flags vague true and false", () => {
    expect(lineFlags("This is great").vague).toBe(true);
    expect(lineFlags("The cat is great").vague).toBe(false);
  });

  it("flags namesSubject true and false", () => {
    expect(lineFlags("The cat is here").namesSubject).toBe(true);
    expect(lineFlags("The litter box smells").namesSubject).toBe(true);
    expect(lineFlags("The odor is bad").namesSubject).toBe(true);
    expect(lineFlags("The purifier works").namesSubject).toBe(true);
    expect(lineFlags("The filter is new").namesSubject).toBe(true);
    expect(lineFlags("The dog is here").namesSubject).toBe(false);
    expect(lineFlags("The house is clean").namesSubject).toBe(false);
  });

  it("flags noStart true and false", () => {
    expect(lineFlags("This is going to be specific to litter box odor.").noStart).toBe(true);
    expect(lineFlags("It's really quiet.").noStart).toBe(true);
    expect(lineFlags("This litter box smells.").noStart).toBe(false);
  });

  it("flags namesSubject true for purified air", () => {
    expect(lineFlags("The purified air is different.").namesSubject).toBe(true);
  });

  it("flags claim true for health claims", () => {
    expect(lineFlags("it helps fight odor and germ -causing microorganisms.").claim).toBe(true);
    expect(lineFlags("kills bacteria").claim).toBe(true);
    expect(lineFlags("antibacterial properties").claim).toBe(true);
    expect(lineFlags("disinfects surfaces").claim).toBe(true);
    expect(lineFlags("sanitize hands").claim).toBe(true);
    expect(lineFlags("sterilize tools").claim).toBe(true);
    expect(lineFlags("virus protection").claim).toBe(true);
    expect(lineFlags("microbe free").claim).toBe(true);
  });

  it("does not flag claim false for non-health claims", () => {
    expect(lineFlags("it was extremely noticeable to everyone.").claim).toBe(false);
    expect(lineFlags("it has a germanium coating.").claim).toBe(false);
  });

  it("flags claim true for extraBanned words", () => {
    expect(lineFlags("a miracle filter", ["miracle"]).claim).toBe(true);
    expect(lineFlags("miraculously quiet", ["miracle"]).claim).toBe(false);
  });
});

describe("eliminate rule", () => {
  it("plain eliminate is not flagged as claim", () => {
    expect(lineFlags("This little air purifier really works to eliminate the litter box odor.").claim).toBe(false);
  });
  it("completely eliminates is still flagged as claim", () => {
    expect(lineFlags("It completely eliminates the odor.").claim).toBe(true);
  });
  it("completely eradicated is still flagged as claim", () => {
    expect(lineFlags("It completely eradicated the odor.").claim).toBe(true);
  });
});

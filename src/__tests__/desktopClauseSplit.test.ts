import { describe, it, expect } from "vitest";
import { clauseLines } from "../../desktop/lib/cutPieces.mjs";
import { markedClauses } from "../../desktop/lib/pickPieces.mjs";

describe("clauseLines standalone split", () => {
  it("splits a leaning-back sentence into two clauses", () => {
    const lines = [
      {
        start: 60.92,
        end: 65.14,
        text: "Instead of mounting it onto a covered litter box or mounting it on the wall, honestly I just propped it on the side of my cat's litter box.",
      },
    ];
    const clauses = clauseLines(lines);
    expect(clauses.length).toBe(2);
    expect(clauses[0].text.endsWith("wall,")).toBe(true);
    expect(clauses[0].wholeStart).toBe(true);
    expect(clauses[0].wholeEnd).toBe(false);
    expect(clauses[1].text).toBe("honestly I just propped it on the side of my cat's litter box.");
    expect(clauses[1].wholeStart).toBe(true);
    expect(clauses[1].wholeEnd).toBe(true);
    expect(clauses[1].afterBut).toBe(false);
    expect(clauses[1].start).toBeGreaterThan(clauses[0].start);
    expect(clauses[1].start).toBeLessThan(65.14);
    expect(clauses[0].end).toBeLessThanOrEqual(clauses[1].start + 0.01);
  });

  it("markedClauses marks the remainder as openable", () => {
    const lines = [
      {
        start: 60.92,
        end: 65.14,
        text: "Instead of mounting it onto a covered litter box or mounting it on the wall, honestly I just propped it on the side of my cat's litter box.",
      },
    ];
    const marked = markedClauses(lines);
    expect(marked.length).toBe(2);
    expect(marked[0].canOpen).toBe(false);
    expect(marked[1].canOpen).toBe(true);
    expect(marked[1].allowed).toBe(true);
  });

  it("word-timed clause 2 starts at the word honestly", () => {
    const sentence = "Instead of mounting it onto a covered litter box or mounting it on the wall, honestly I just propped it on the side of my cat's litter box.";
    const tokens = sentence.split(/\s+/);
    let t = 60.92;
    const words = tokens.map((tok) => {
      const w = { text: tok, start: t, end: t + 0.3 };
      t += 0.3;
      return w;
    });
    const lines = [{ start: 60.92, end: t, text: sentence, words }];
    const clauses = clauseLines(lines);
    expect(clauses.length).toBe(2);
    const honestlyWord = words.find((w) => w.text.toLowerCase() === "honestly");
    expect(honestlyWord).toBeDefined();
    expect(clauses[1].start).toBeCloseTo(honestlyWord!.start, 2);
  });

  it("keeps these as one clause", () => {
    const cases = [
      "Instead of mounting it, which is nice and quick to do.",
      "The pre-filter is also treated with catechin, which is a compound from green tea.",
      "Also, it has a fan and a filter.",
      "I put it on the litter box, and the smell went away.",
      "Instead of mounting it on the wall I propped it on the box.",
      "So this is a 2.2 pound bag of activated carbon, zeolite and negative ion balls.",
      "So this little air purifier, again, it's very simple.",
      "So if anything goes wrong with the fan, you can contact the company and get it sorted out for free.",
    ];
    for (const text of cases) {
      const lines = [{ start: 0, end: 5, text }];
      const clauses = clauseLines(lines);
      expect(clauses.length).toBe(1);
    }
  });

  it("a but sentence still splits at but", () => {
    const lines = [
      {
        start: 0,
        end: 5,
        text: "Instead of mounting it on the wall, but I propped it on the side of the box today.",
      },
    ];
    const clauses = clauseLines(lines);
    expect(clauses.length).toBe(2);
    expect(clauses[1].afterBut).toBe(true);
    expect(clauses[1].wholeStart).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { parseViewerAsks, viewerAsksNote } from "../../desktop/lib/viewerAsks.mjs";

describe("parseViewerAsks", () => {
  it("returns empty result for non-string input", () => {
    expect(parseViewerAsks(null as unknown)).toEqual({ asks: [], dropped: 0 });
    expect(parseViewerAsks(undefined as unknown)).toEqual({ asks: [], dropped: 0 });
    expect(parseViewerAsks(123 as unknown)).toEqual({ asks: [], dropped: 0 });
  });

  it("parses basic asks with words", () => {
    const text = `# What viewers ask
Notes like this line are ignored.
- I can smell it from the couch | couch, smell
- Is it loud? | loud, noise, quiet
- My asthma gets worse | asthma
- What actually works?`;

    const result = parseViewerAsks(text);
    expect(result.asks).toEqual([
      { ask: "I can smell it from the couch", words: ["couch", "smell"] },
      { ask: "Is it loud?", words: ["loud", "noise", "quiet"] },
      { ask: "What actually works?", words: [] },
    ]);
    expect(result.dropped).toBe(1);
  });

  it("skips empty asks", () => {
    const text = `- | words
- `;
    const result = parseViewerAsks(text);
    expect(result.asks).toEqual([]);
    expect(result.dropped).toBe(0);
  });

  it("drops health-related asks", () => {
    const text = `- Is it healthy?
- It causes allergies
- My asthma flares up
- Medical advice needed
- It spreads disease
- Antimicrobial properties
- I feel sick
- Hard to breathe
- Lung issues`;
    const result = parseViewerAsks(text);
    expect(result.asks).toEqual([]);
    expect(result.dropped).toBe(9);
  });

  it("drops asks with health words in keywords", () => {
    const text = `- Good for skin | health, skin
- Safe for kids | medical, safe`;
    const result = parseViewerAsks(text);
    expect(result.asks).toEqual([]);
    expect(result.dropped).toBe(2);
  });

  it("limits to 8 asks", () => {
    const lines = Array.from({ length: 10 }, (_, i) => `- Ask ${i}`);
    const text = lines.join("\n");
    const result = parseViewerAsks(text);
    expect(result.asks.length).toBe(8);
    expect(result.dropped).toBe(0);
  });

  it("skips asks longer than 120 characters", () => {
    const longAsk = "a".repeat(121);
    const shortAsk = "a".repeat(120);
    const text = `- ${longAsk}
- ${shortAsk}`;
    const result = parseViewerAsks(text);
    expect(result.asks.length).toBe(1);
    expect(result.asks[0].ask).toBe(shortAsk);
    expect(result.dropped).toBe(0);
  });

  it("handles mixed content correctly", () => {
    const text = `- Valid ask | word1, word2
- Health issue | health
- Another valid ask`;
    const result = parseViewerAsks(text);
    expect(result.asks).toEqual([
      { ask: "Valid ask", words: ["word1", "word2"] },
      { ask: "Another valid ask", words: [] },
    ]);
    expect(result.dropped).toBe(1);
  });
});

describe("viewerAsksNote", () => {
  it("returns empty string for empty or missing list", () => {
    expect(viewerAsksNote([])).toBe("");
    expect(viewerAsksNote(null as unknown)).toBe("");
    expect(viewerAsksNote(undefined as unknown)).toBe("");
  });

  it("formats note correctly", () => {
    const asks = [
      { ask: "I can smell it from the couch", words: ["couch", "smell"] },
      { ask: "Is it loud?", words: ["loud", "noise", "quiet"] },
    ];
    const note = viewerAsksNote(asks);
    expect(note).toContain("\n\nWHAT VIEWERS ASK");
    expect(note).toContain("- I can smell it from the couch");
    expect(note).toContain("- Is it loud?");
    expect(note).toContain("Never invent an answer.");
  });
});

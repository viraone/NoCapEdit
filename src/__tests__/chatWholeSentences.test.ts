import { describe, expect, it } from "vitest";
import { wholeSentenceParts } from "@/lib/chat/wholeSentences";

function w(text: string, start: number, end: number) {
  return { text, start, end };
}

const words = [
  w("I", 46, 46.4),
  w("was", 46.4, 46.8),
  w("happy.", 46.8, 47.4),
  w("We", 48.4, 48.7),
  w("had", 48.7, 49),
  w("problems", 49, 49.8),
  w("with", 50, 50.3),
  w("it.", 50.3, 50.6),
  w("However,", 51, 51.5),
  w("I", 51.5, 51.7),
  w("noticed", 51.7, 52.3),
  w("the", 52.3, 52.5),
  w("smell", 52.5, 53),
  w("was", 55.6, 55.9),
  w("gone.", 56.2, 56.8),
  w("Next", 60, 60.4),
  w("thing.", 60.4, 61),
];

const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, "0")}`;

describe("wholeSentenceParts", () => {
  it("a. adjusts start and end to whole sentences", () => {
    const parts = [{ from: 50, to: 56 }];
    const result = wholeSentenceParts(parts, words, clock);
    expect(result.parts).toEqual([{ from: 48.4, to: 56.8 }]);
    expect(result.changed).toBe(true);
    expect(result.notes).toEqual([
      "The part at 0:50.00 starts in the middle of a sentence. It would start at 0:48.40 instead.",
      "The part at 0:50.00 stops in the middle of a sentence. It would end at 0:56.80 instead of 0:56.00.",
    ]);
  });

  it("b. leaves a whole sentence unchanged", () => {
    const parts = [{ from: 48.4, to: 50.6 }];
    const result = wholeSentenceParts(parts, words, clock);
    expect(result.parts).toEqual([{ from: 48.4, to: 50.6 }]);
    expect(result.notes).toEqual([]);
    expect(result.changed).toBe(false);
  });

  it("c. with limit 1, start moves later and end adjusts", () => {
    const parts = [{ from: 50, to: 56 }];
    const result = wholeSentenceParts(parts, words, clock, 1);
    expect(result.parts).toEqual([{ from: 51, to: 56.8 }]);
  });

  it("d. two parts: second part start respects prevTo", () => {
    const parts = [
      { from: 46, to: 47.4 },
      { from: 50, to: 53 },
    ];
    const result = wholeSentenceParts(parts, words, clock);
    expect(result.parts[0]).toEqual({ from: 46, to: 47.4 });
    expect(result.parts[1].from).toBe(48.4);
    // No overlap
    expect(result.parts[0].to).toBeLessThanOrEqual(result.parts[1].from);
  });

  it("e. two parts: first part end respects nextFrom", () => {
    const parts = [
      { from: 46, to: 49.5 },
      { from: 50, to: 53 },
    ];
    const result = wholeSentenceParts(parts, words, clock);
    expect(result.parts[0].to).toBeLessThanOrEqual(50);
    // The first part stops mid-sentence; 50.6 > nextFrom (50) so LATER fails.
    // EARLIER: "happy." ends at 47.4, which is within limit 3 of 49.5.
    expect(result.parts[0].to).toBe(47.4);
    expect(result.notes.some((n) => n.includes("It would end at 0:47.40"))).toBe(true);
  });

  it("f. no words returns parts unchanged", () => {
    const result = wholeSentenceParts([{ from: 1, to: 5 }], [], clock);
    expect(result).toEqual({ parts: [{ from: 1, to: 5 }], notes: [], changed: false });
  });

  it("g. inputs are not mutated", () => {
    const parts = [{ from: 50, to: 56 }];
    const partsCopy = JSON.parse(JSON.stringify(parts));
    const wordsCopy = JSON.parse(JSON.stringify(words));
    wholeSentenceParts(parts, words, clock);
    expect(parts).toEqual(partsCopy);
    expect(words).toEqual(wordsCopy);
  });
});

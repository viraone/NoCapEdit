import { describe, expect, it } from "vitest";
import { cutSentenceOffer, keptOutside, timeCutRanges, timeCutsFirst } from "@/lib/chat/cutSentences";
import type { PlanStep } from "@/lib/chat/wholeEdit";

const clock = (t: number) => t.toFixed(1);
/** Words spread evenly from `from` to `to`. */
const say = (text: string, from: number, to: number) => {
  const list = text.split(" ");
  const each = (to - from) / list.length;
  return list.map((t, i) => ({ text: t, start: from + i * each, end: from + (i + 1) * each }));
};

describe("cutSentenceOffer", () => {
  it("quotes the start of a sentence a cut would take off, and moves the cut back", () => {
    const words = [...say("This is a test of the ability of the filter.", 0.4, 8), ...say("We have set up.", 9, 11)];
    const offer = cutSentenceOffer([{ from: 0, to: 4 }], words, 12, clock);
    expect(offer.changed).toBe(true);
    expect(offer.parts[0].from).toBeLessThan(1);
    expect(offer.notes.join(" ")).toContain("takes the start off a sentence: “This is a test");
  });

  it("quotes words left behind after a cut", () => {
    const words = [...say("It costs several thousand", 40, 49.2), ...say("dollars.", 49.4, 50), ...say("We will now begin.", 50.2, 52)];
    const offer = cutSentenceOffer([{ from: 30, to: 49.3 }], words, 60, clock);
    expect(offer.notes.join(" ")).toContain("leaves the end of a sentence behind: “dollars.”");
  });

  it("says nothing when the cut falls between sentences", () => {
    const words = [...say("Hello there.", 0, 2), ...say("Good bye.", 6, 8)];
    expect(cutSentenceOffer([{ from: 3, to: 5 }], words, 8, clock).notes).toEqual([]);
  });
});

describe("cut ranges", () => {
  it("keeps what is outside the cuts, merging overlaps", () => {
    expect(keptOutside([{ from: 2, to: 5 }, { from: 4, to: 8 }], 10)).toEqual([{ from: 0, to: 2 }, { from: 8, to: 10 }]);
  });

  it("reads time cuts only, not cuts of chosen words", () => {
    const start = { kind: "change", summary: "", raw: { type: "cut_start" }, change: { type: "cut_start", seconds: 4, summary: "" } };
    const words = { kind: "change", summary: "", raw: { type: "cut_words" }, change: { type: "cut_words", ranges: [{ from: 6, to: 7 }], summary: "" } };
    expect(timeCutRanges([start, words] as PlanStep[])).toEqual([{ from: 0, to: 4 }]);
  });
});

it("moves time cuts ahead of the filler and pause cuts", () => {
  const step = (type: string) => ({ kind: "change", summary: type, raw: { type }, change: { type } }) as unknown as PlanStep;
  const out = timeCutsFirst([step("make_captions"), step("cut_fillers"), step("voice_loud"), step("cut_time"), step("cut_start")]);
  expect(out.map((s) => s.summary)).toEqual(["make_captions", "cut_time", "cut_start", "cut_fillers", "voice_loud"]);
});

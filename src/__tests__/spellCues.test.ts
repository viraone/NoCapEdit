import { describe, expect, it } from "vitest";
import { spellCues } from "@/lib/captions/spellCues";
import type { CaptionCue } from "@/lib/models/project";

const w = (text: string, start: number, end: number) => ({ text, start, end });
const texts = (c: CaptionCue) => (c.words ?? []).map((x) => x.text);

describe("spellCues", () => {
  it("a) phrase across two captions", () => {
    const A: CaptionCue = {
      id: "a",
      start: 0,
      end: 1,
      text: "the purified",
      words: [w("the", 0, 0.4), w("purified", 0.4, 1)],
    };
    const B: CaptionCue = {
      id: "b",
      start: 1,
      end: 2,
      text: "air filter.",
      words: [w("air", 1, 1.5), w("filter.", 1.5, 2)],
    };
    const r = spellCues([A, B], [{ from: "purified air", to: "Purrified Air" }], { exact: true });
    expect(r.changed).toBe(1);
    expect(r.cues.length).toBe(2);
    expect(r.cues[0].text).toBe("the Purrified");
    expect(texts(r.cues[0])).toEqual(["the", "Purrified"]);
    expect(r.cues[0].words![1].start).toBe(0.4);
    expect(r.cues[0].words![1].end).toBe(1);
    expect(r.cues[1].text).toBe("Air filter.");
    expect(texts(r.cues[1])).toEqual(["Air", "filter."]);
  });

  it("b) the doubled word", () => {
    const A: CaptionCue = {
      id: "a",
      start: 0,
      end: 1,
      text: "the purified",
      words: [w("the", 0, 0.4), w("purified", 0.4, 1)],
    };
    const B: CaptionCue = {
      id: "b",
      start: 1,
      end: 2,
      text: "air filter.",
      words: [w("air", 1, 1.5), w("filter.", 1.5, 2)],
    };
    const r = spellCues([A, B], [{ from: "purified", to: "Purrified Air" }]);
    expect(r.changed).toBe(1);
    expect(r.cues[0].text).toBe("the Purrified");
    expect(texts(r.cues[0])).toEqual(["the", "Purrified"]);
    expect(r.cues[1].text).toBe("Air filter.");
    expect(texts(r.cues[1])).toEqual(["Air", "filter."]);
    expect(r.cues.map((c) => c.text).join(" ")).toBe("the Purrified Air filter.");
  });

  it("c) one word becomes two", () => {
    const cue: CaptionCue = {
      id: "c",
      start: 0,
      end: 2,
      text: "purified works",
      words: [w("purified", 0, 1), w("works", 1, 2)],
    };
    const r = spellCues([cue], [{ from: "purified", to: "Purrified Air" }]);
    expect(r.cues[0].text).toBe("Purrified Air works");
    expect(texts(r.cues[0])).toEqual(["Purrified", "Air", "works"]);
    expect(r.cues[0].words![0].start).toBe(0);
    expect(r.cues[0].words![0].end).toBeCloseTo(0.5);
    expect(r.cues[0].words![1].start).toBeCloseTo(0.5);
    expect(r.cues[0].words![1].end).toBeCloseTo(1);
    expect(r.cues[0].words![2].start).toBe(1);
    expect(r.cues[0].words![2].end).toBe(2);
  });

  it("d) clock switch", () => {
    const d: CaptionCue = {
      id: "d",
      start: 5,
      end: 7,
      text: "ppm at 1 .47.",
      words: [w("ppm", 5, 5.4), w("at", 5.4, 5.8), w("1", 5.8, 6.2), w(".47.", 6.2, 7)],
    };
    const r = spellCues([d], [], { clock: true });
    expect(r.changed).toBe(1);
    expect(r.cues[0].text).toBe("ppm at 1:47.");
    expect(texts(r.cues[0])).toEqual(["ppm", "at", "1:47."]);
    expect(r.cues[0].words![2].start).toBe(5.8);
    expect(r.cues[0].words![2].end).toBe(7);
    const r2 = spellCues([d], [], {});
    expect(r2.changed).toBe(0);
    expect(r2.cues[0].text).toBe("ppm at 1 .47.");
  });

  it("e) the merge empties a caption", () => {
    const A: CaptionCue = {
      id: "a",
      start: 0,
      end: 1,
      text: "at 1",
      words: [w("at", 0, 0.5), w("1", 0.5, 1)],
    };
    const B: CaptionCue = {
      id: "b",
      start: 1,
      end: 1.6,
      text: ".47",
      words: [w(".47", 1, 1.6)],
    };
    const r = spellCues([A, B], [{ from: "1.47", to: "1:47" }]);
    expect(r.cues.length).toBe(1);
    expect(r.cues[0].id).toBe("a");
    expect(r.cues[0].text).toBe("at 1:47");
    expect(r.cues[0].end).toBe(1.6);
    expect(texts(r.cues[0])).toEqual(["at", "1:47"]);
  });

  it("f) no words array", () => {
    const cue: CaptionCue = {
      id: "f",
      start: 0,
      end: 1,
      text: "so purified, then",
    };
    const r = spellCues([cue], [{ from: "purified", to: "Purrified Air" }]);
    expect(r.cues[0].text).toBe("so Purrified Air, then");
    expect("words" in r.cues[0]).toBe(false);
  });

  it("g) nothing matches", () => {
    const A: CaptionCue = {
      id: "a",
      start: 0,
      end: 1,
      text: "the purified",
      words: [w("the", 0, 0.4), w("purified", 0.4, 1)],
    };
    const B: CaptionCue = {
      id: "b",
      start: 1,
      end: 2,
      text: "air filter.",
      words: [w("air", 1, 1.5), w("filter.", 1.5, 2)],
    };
    const input = [A, B];
    const r = spellCues(input, [{ from: "zebra", to: "Zebra" }]);
    expect(r.changed).toBe(0);
    expect(r.cues[0]).toBe(A);
    expect(r.cues[1]).toBe(B);
    expect(r.cues).not.toBe(input);
  });

  it("h) text edited by hand (words do not match the text)", () => {
    const words = [w("mi", 0, 0.3), w("purified", 0.3, 0.6), w("air", 0.6, 1)];
    const cue: CaptionCue = {
      id: "h",
      start: 0,
      end: 1,
      text: "my purified air",
      words,
    };
    const r = spellCues([cue], [{ from: "purified air", to: "Purrified Air" }]);
    expect(r.cues[0].text).toBe("my Purrified Air");
    expect(r.cues[0].words).toBe(words);
  });

  it("i) never changes its input", () => {
    const A: CaptionCue = {
      id: "a",
      start: 0,
      end: 1,
      text: "the purified",
      words: [w("the", 0, 0.4), w("purified", 0.4, 1)],
    };
    const B: CaptionCue = {
      id: "b",
      start: 1,
      end: 2,
      text: "air filter.",
      words: [w("air", 1, 1.5), w("filter.", 1.5, 2)],
    };
    spellCues([A, B], [{ from: "purified air", to: "Purrified Air" }], { exact: true });
    expect(A.text).toBe("the purified");
    expect(A.words![1].text).toBe("purified");
    expect(B.text).toBe("air filter.");
  });

  it("j) several fixes in order", () => {
    const cue: CaptionCue = {
      id: "j",
      start: 0,
      end: 3,
      text: "purified air at 1 .47 and 1 .57",
    };
    const fixes = [
      { from: "purified", to: "Purrified Air" },
      { from: "1.47", to: "1:47" },
      { from: "1.57", to: "1:57" },
    ];
    const r = spellCues([cue], fixes, { exact: true });
    expect(r.cues[0].text).toBe("Purrified Air at 1:47 and 1:57");
    expect(r.changed).toBe(3);
  });

  it("k) running it twice changes nothing the second time", () => {
    const cue: CaptionCue = {
      id: "j",
      start: 0,
      end: 3,
      text: "purified air at 1 .47 and 1 .57",
    };
    const fixes = [
      { from: "purified", to: "Purrified Air" },
      { from: "1.47", to: "1:47" },
      { from: "1.57", to: "1:57" },
    ];
    const r = spellCues([cue], fixes, { exact: true });
    const r2 = spellCues(r.cues, fixes, { exact: true });
    expect(r2.changed).toBe(0);
    expect(r2.cues[0].text).toBe("Purrified Air at 1:47 and 1:57");
  });

  it("l) keyWord follows the edit", () => {
    const cue: CaptionCue = {
      id: "l",
      start: 0,
      end: 1,
      text: "purified air works",
      keyWord: { text: "works", index: 2 },
    };
    const r = spellCues([cue], [{ from: "purified air", to: "Purrified Air" }]);
    expect(r.cues[0].text).toBe("Purrified Air works");
    expect(r.cues[0].keyWord).toEqual({ text: "works", index: 2 });
  });

  it("m) translatedText is left alone", () => {
    const cue: CaptionCue = {
      id: "m",
      start: 0,
      end: 1,
      text: "purified air",
      translatedText: "purified air",
    };
    const r = spellCues([cue], [{ from: "purified air", to: "Purrified Air" }]);
    expect(r.cues[0].text).toBe("Purrified Air");
    expect(r.cues[0].translatedText).toBe("purified air");
  });
});

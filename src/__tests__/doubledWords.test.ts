import { describe, expect, it } from "vitest";
import { dropReplayedWords, removeDoubledWords } from "@/lib/speech/doubledWords";
import { buildCues } from "@/lib/speech/captionBuilder";
import type { CaptionCue, WordTiming } from "@/lib/models/project";

const w = (text: string, start: number, end: number): WordTiming => ({ text, start, end });

describe("dropReplayedWords", () => {
  it("keeps the later copy of a replayed window", () => {
    const words = [
      w("money", 20, 21),
      w("I", 25.3, 25.4),
      w("went", 25.4, 25.6),
      w("to", 25.6, 26),
      w("Nashville", 26, 27),
      w("I", 25.3, 25.4),
      w("went", 25.4, 25.6),
      w("to", 25.6, 26),
      w("Nashville", 26, 27),
      w("free", 31, 32),
    ];
    const out = dropReplayedWords(words);
    expect(out.map((x) => x.text)).toEqual(["money", "I", "went", "to", "Nashville", "free"]);
    expect(out[1]).toBe(words[5]);
    expect(out[2]).toBe(words[6]);
    expect(out[3]).toBe(words[7]);
    expect(out[4]).toBe(words[8]);
  });

  it("removes junk piled at the end of the earlier tail too", () => {
    const words = [
      w("money", 20, 21),
      w("I", 25.3, 25.4),
      w("went", 25.4, 25.6),
      w("to", 25.6, 26),
      w("Nashville", 26, 27),
      ...Array.from({ length: 20 }, (_, k) => w("junk" + k, 29.98, 30.03)),
      w("I", 25.3, 25.4),
      w("went", 25.4, 25.6),
      w("to", 25.6, 26),
      w("Nashville", 26, 27),
      w("free", 31, 32),
    ];
    const out = dropReplayedWords(words);
    expect(out.map((x) => x.text)).toEqual(["money", "I", "went", "to", "Nashville", "free"]);
  });

  it("keeps a real repeat said one word after the other", () => {
    const words = [w("I", 1, 1.2), w("I", 1.2, 1.4)];
    expect(dropReplayedWords(words).map((x) => x.text)).toEqual(["I", "I"]);
  });

  it("changes nothing when the jump back shares no text with the tail", () => {
    const words = [w("a", 10, 10.2), w("b", 10.2, 10.4), w("c", 10.4, 10.6), w("x", 5, 5.2), w("y", 5.2, 5.4)];
    expect(dropReplayedWords(words).map((x) => x.text)).toEqual(["a", "b", "c", "x", "y"]);
  });

  it("changes nothing for a jitter back of 0.1 s", () => {
    const words = [w("a", 10, 10.2), w("b", 10.2, 10.4), w("a", 10.1, 10.3)];
    expect(dropReplayedWords(words).map((x) => x.text)).toEqual(["a", "b", "a"]);
  });
});

describe("removeDoubledWords", () => {
  const group = (words: WordTiming[]) => buildCues(words);

  it("removes the overlapping copy and regroups the run", () => {
    const cues = [
      { id: "1", start: 25.3, end: 25.5, text: "I I", words: [w("I", 25.3, 25.4), w("I", 25.3, 25.38)], anchor: null },
      { id: "2", start: 25.38, end: 25.6, text: "went went", words: [w("went", 25.38, 25.52), w("went", 25.4, 25.52)], anchor: null },
      { id: "3", start: 25.6, end: 26.1, text: "to to", words: [w("to", 25.6, 26), w("to", 25.6, 25.98)], anchor: null },
      { id: "4", start: 26, end: 27.1, text: "Nashville Nashville", words: [w("Nashville", 26, 27), w("Nashville", 26, 26.98)], anchor: null },
    ] as CaptionCue[];
    const { cues: out, removed } = removeDoubledWords(cues, group);
    expect(removed).toBe(4);
    expect(out.map((c) => c.text).join(" ")).toBe("I went to Nashville");
  });

  it("leaves a real repeat with sequential times untouched", () => {
    const cues = [
      { id: "1", start: 1, end: 1.5, text: "I I", words: [w("I", 1, 1.2), w("I", 1.2, 1.4)], anchor: null },
    ] as CaptionCue[];
    const out = removeDoubledWords(cues, group);
    expect(out.removed).toBe(0);
    expect(out.cues).toBe(cues);
  });

  it("leaves a single lone twin untouched", () => {
    const cues = [
      { id: "1", start: 1, end: 1.5, text: "I I", words: [w("I", 1, 1.2), w("I", 1, 1.2)], anchor: null },
    ] as CaptionCue[];
    const out = removeDoubledWords(cues, group);
    expect(out.removed).toBe(0);
    expect(out.cues).toBe(cues);
  });

  it("returns an edited (non-intact) cue as the same object", () => {
    const cues = [
      { id: "1", start: 1, end: 2, text: "edited by hand", words: [w("I", 1, 1.2), w("I", 1, 1.2)], anchor: null },
    ] as CaptionCue[];
    const out = removeDoubledWords(cues, group);
    expect(out.removed).toBe(0);
    expect(out.cues).toBe(cues);
    expect(out.cues[0]).toBe(cues[0]);
  });

  it("does not let a rebuilt run end later than the old run did", () => {
    const cues = [
      { id: "1", start: 25.3, end: 25.5, text: "I I", words: [w("I", 25.3, 25.4), w("I", 25.3, 25.38)], anchor: null },
      { id: "2", start: 25.38, end: 25.6, text: "went went", words: [w("went", 25.38, 25.52), w("went", 25.4, 25.52)], anchor: null },
      { id: "3", start: 25.6, end: 26.1, text: "to to", words: [w("to", 25.6, 26), w("to", 25.6, 25.98)], anchor: null },
      { id: "4", start: 26, end: 27.1, text: "Nashville Nashville", words: [w("Nashville", 26, 27), w("Nashville", 26, 26.98)], anchor: null },
      { id: "5", start: 30, end: 31, text: "later", words: [w("later", 30, 30.5)], anchor: null },
    ] as CaptionCue[];
    const { cues: out } = removeDoubledWords(cues, group);
    const rebuilt = out.filter((c) => c.start < 30);
    expect(Math.max(...rebuilt.map((c) => c.end))).toBeLessThanOrEqual(27.1);
  });
});

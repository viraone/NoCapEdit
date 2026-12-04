import { describe, expect, it } from "vitest";
import { cutCueToWindow } from "@/lib/captions/clipText";
import type { CaptionCue, WordTiming } from "@/lib/models/project";

const w = (text: string, start: number, end: number): WordTiming => ({ text, start, end });

describe("cutCueToWindow", () => {
  it("drops leading words and returns the matching substring", () => {
    const cue: CaptionCue = {
      id: "1",
      start: 0,
      end: 2,
      text: "was was awesome. awesome.",
      words: [
        w("was", 0, 0.4),
        w("was", 0.4, 0.8),
        w("awesome.", 0.8, 1.4),
        w("awesome.", 1.4, 2),
      ],
      anchor: null,
    };
    const out = cutCueToWindow(cue, 1.4, 0, 5);
    expect(out).not.toBeNull();
    expect(out!.text).toBe("awesome.");
    expect(out!.words).toHaveLength(1);
    expect(out!.words![0].text).toBe("awesome.");
    expect(out!.words![0].start).toBeCloseTo(0);
    expect(out!.words![0].end).toBeCloseTo(0.6);
  });

  it("drops trailing words and returns the matching substring", () => {
    const cue: CaptionCue = {
      id: "1",
      start: 0,
      end: 1.3,
      text: "I got laid off.",
      words: [
        w("I", 0, 0.2),
        w("got", 0.2, 0.5),
        w("laid", 0.5, 0.9),
        w("off.", 0.9, 1.3),
      ],
      anchor: null,
    };
    const out = cutCueToWindow(cue, 0, 0, 0.9);
    expect(out).not.toBeNull();
    expect(out!.text).toBe("I got laid");
    expect(out!.words).toHaveLength(3);
  });

  it("keeps text identical when nothing is dropped, including newlines", () => {
    const cue: CaptionCue = {
      id: "1",
      start: 0,
      end: 2,
      text: "hello\nworld",
      words: [w("hello", 0, 1), w("world", 1, 2)],
      anchor: null,
    };
    const out = cutCueToWindow(cue, 0, 0, 5);
    expect(out).not.toBeNull();
    expect(out!.text).toBe("hello\nworld");
  });

  it("handles hand correction with same token count and newline", () => {
    const cue: CaptionCue = {
      id: "1",
      start: 0,
      end: 2,
      text: "Ive got\nlaid off!",
      words: [w("I've", 0, 0.5), w("got", 0.5, 1), w("laid", 1, 1.5), w("off", 1.5, 2)],
      anchor: null,
    };
    const out = cutCueToWindow(cue, 0, 0, 1.5);
    expect(out).not.toBeNull();
    expect(out!.text).toBe("Ive got\nlaid");
  });

  it("reworded caption: drops matching tail word", () => {
    const cue: CaptionCue = {
      id: "1",
      start: 0,
      end: 2,
      text: "I got totally laid off.",
      words: [w("I", 0, 0.3), w("got", 0.3, 0.6), w("laid", 0.6, 1), w("off.", 1, 1.5)],
      anchor: null,
    };
    const out = cutCueToWindow(cue, 0, 0, 1);
    expect(out).not.toBeNull();
    expect(out!.text).toBe("I got totally laid");
  });

  it("reworded caption: picks by position when counts match even if tail spelling differs", () => {
    const cue: CaptionCue = {
      id: "1",
      start: 0,
      end: 2,
      text: "They let me go",
      words: [w("I", 0, 0.3), w("got", 0.3, 0.6), w("laid", 0.6, 1), w("off.", 1, 1.5)],
      anchor: null,
    };
    const out = cutCueToWindow(cue, 0, 0, 1);
    expect(out).not.toBeNull();
    expect(out!.text).toBe("They let me");
  });

  it("returns text unchanged when words is undefined", () => {
    const cue: CaptionCue = {
      id: "1",
      start: 0,
      end: 2,
      text: "hello world",
      anchor: null,
    };
    const out = cutCueToWindow(cue, 0, 0, 5);
    expect(out).not.toBeNull();
    expect(out!.text).toBe("hello world");
    expect(out!.words).toBeUndefined();
  });

  it("returns null when every word is outside the window", () => {
    const cue: CaptionCue = {
      id: "1",
      start: 0,
      end: 2,
      text: "hello world",
      words: [w("hello", 0, 1), w("world", 1, 2)],
      anchor: null,
    };
    const out = cutCueToWindow(cue, 0, 5, 10);
    expect(out).toBeNull();
  });

  it("stale timings: not null, text unchanged", () => {
    const cue: CaptionCue = {
      id: "1",
      start: 100,
      end: 102,
      text: "hello world",
      words: [w("hello", 0, 0.5), w("world", 0.5, 1)],
      anchor: null,
    };
    const out = cutCueToWindow(cue, 99, 0, 5);
    expect(out).not.toBeNull();
    expect(out!.text).toBe("hello world");
  });

  it("picks tokens by position when counts match even if spelling differs", () => {
    const cue: CaptionCue = {
      id: "1",
      start: 0,
      end: 2,
      text: "My name is Sam",
      words: [w("My", 0, 0.5), w("name", 0.5, 1), w("is", 1, 1.5), w("Pam", 1.5, 2)],
      anchor: null,
    };
    const out = cutCueToWindow(cue, 0.5, 0, 5);
    expect(out).not.toBeNull();
    expect(out!.text).toBe("name is Sam");
    expect(out!.words).toHaveLength(3);
  });

  it("keeps zero-length words inside the window and drops them outside", () => {
    const cue: CaptionCue = {
      id: "1",
      start: 0,
      end: 2,
      text: "a b c",
      words: [w("a", 0, 1), w("b", 1, 1), w("c", 1, 2)],
      anchor: null,
    };
    const out1 = cutCueToWindow(cue, 0, 0, 2);
    expect(out1).not.toBeNull();
    expect(out1!.text).toBe("a b c");
    expect(out1!.words).toHaveLength(3);

    const out2 = cutCueToWindow(cue, 0, 1.5, 2);
    expect(out2).not.toBeNull();
    expect(out2!.text).toBe("c");
    expect(out2!.words).toHaveLength(1);
  });

  it("does not mutate the input cue", () => {
    const cue: CaptionCue = {
      id: "1",
      start: 0,
      end: 2,
      text: "was was awesome. awesome.",
      words: [
        w("was", 0, 0.4),
        w("was", 0.4, 0.8),
        w("awesome.", 0.8, 1.4),
        w("awesome.", 1.4, 2),
      ],
      anchor: null,
    };
    const originalText = cue.text;
    const originalWords = cue.words!.map((x) => ({ ...x }));
    cutCueToWindow(cue, 1.4, 0, 5);
    expect(cue.text).toBe(originalText);
    expect(cue.words).toHaveLength(4);
    for (let i = 0; i < originalWords.length; i++) {
      expect(cue.words![i].text).toBe(originalWords[i].text);
      expect(cue.words![i].start).toBe(originalWords[i].start);
      expect(cue.words![i].end).toBe(originalWords[i].end);
    }
  });
});

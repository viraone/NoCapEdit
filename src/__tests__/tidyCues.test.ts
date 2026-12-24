import { describe, it, expect } from "vitest";
import { tidyCues } from "@/lib/chat/tidyCues";
import type { CaptionCue } from "@/lib/models/project";

describe("tidyCues", () => {
  it("joins decimal split words and merges a short flash cue", () => {
    const cues: CaptionCue[] = [
      {
        id: "1",
        start: 0,
        end: 0.14,
        text: "this",
        words: [{ text: "this", start: 0, end: 0.14 }],
      },
      {
        id: "2",
        start: 0.14,
        end: 2,
        text: "is a 2 .2",
        words: [
          { text: "is", start: 0.14, end: 0.5 },
          { text: "a", start: 0.5, end: 0.8 },
          { text: "2", start: 0.8, end: 1.2 },
          { text: ".2", start: 1.2, end: 2 },
        ],
      },
    ];
    const out = tidyCues(cues);
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe("This is a 2.2");
    expect(out[0].start).toBe(0);
    expect(out[0].end).toBe(2);
    expect(out[0].words).toHaveLength(4);
  });

  it("capitalizes the first letter after a sentence-ending word", () => {
    const cues: CaptionCue[] = [
      {
        id: "1",
        start: 0,
        end: 1,
        text: "box.",
        words: [{ text: "box.", start: 0, end: 1 }],
      },
      {
        id: "2",
        start: 1.2,
        end: 3,
        text: "the Purrified",
        words: [
          { text: "the", start: 1.2, end: 1.6 },
          { text: "Purrified", start: 1.6, end: 3 },
        ],
      },
    ];
    const out = tidyCues(cues);
    expect(out[1].text).toBe("The Purrified");
  });

  it("does not mutate the input objects", () => {
    const cues: CaptionCue[] = [
      {
        id: "1",
        start: 0,
        end: 1,
        text: "hello",
        words: [{ text: "hello", start: 0, end: 1 }],
      },
    ];
    const snapshot = JSON.parse(JSON.stringify(cues));
    tidyCues(cues);
    expect(cues).toEqual(snapshot);
  });

  it("does not merge a short cue ending with a period", () => {
    const cues: CaptionCue[] = [
      {
        id: "1",
        start: 0,
        end: 0.1,
        text: "hi.",
        words: [{ text: "hi.", start: 0, end: 0.1 }],
      },
      {
        id: "2",
        start: 0.15,
        end: 2,
        text: "there",
        words: [{ text: "there", start: 0.15, end: 2 }],
      },
    ];
    const out = tidyCues(cues);
    expect(out).toHaveLength(2);
  });

  it("joins split decimal across neighbouring cues", () => {
    const cues: CaptionCue[] = [
      {
        id: "1",
        start: 0,
        end: 1,
        text: "This is a 2",
        words: [
          { text: "This", start: 0, end: 0.2 },
          { text: "is", start: 0.2, end: 0.4 },
          { text: "a", start: 0.4, end: 0.6 },
          { text: "2", start: 0.6, end: 1 },
        ],
      },
      {
        id: "2",
        start: 1,
        end: 2,
        text: ".2 pound bag",
        words: [
          { text: ".2", start: 1, end: 1.2 },
          { text: "pound", start: 1.2, end: 1.6 },
          { text: "bag", start: 1.6, end: 2 },
        ],
      },
    ];
    const out = tidyCues(cues);
    expect(out).toHaveLength(2);
    expect(out[0].text).toBe("This is a 2.2");
    expect(out[1].text).toBe("pound bag");
  });
});

import { describe, expect, it } from "vitest";
import { fixAcrossTwo, captionsNear } from "@/lib/chat/captionAcross";

const cues = [
  { id: "c1", start: 20.0, text: "this filter was used" },
  { id: "c2", start: 24.1, text: "every day in the last" },
  { id: "c3", start: 25.9, text: "14 months which is" },
  { id: "c4", start: 27.4, text: "incredible." },
];

describe("fixAcrossTwo", () => {
  it("a. splits a fix across two captions, dropping identical halves", () => {
    const result = fixAcrossTwo(
      cues,
      "in the last 14 months",
      "and it lasted 14 months",
      26
    );
    expect(result).toEqual([
      { cueId: "c2", from: "in the last", to: "and it lasted" },
    ]);
  });

  it("b. splits a fix across two captions, both halves differ", () => {
    const result = fixAcrossTwo(
      cues,
      "the last 14 months which",
      "the past 15 months that",
      26
    );
    expect(result).toEqual([
      { cueId: "c2", from: "the last", to: "the past" },
      { cueId: "c3", from: "14 months which", to: "15 months that" },
    ]);
  });

  it("c. words inside one caption only return null", () => {
    expect(fixAcrossTwo(cues, "every day", "every single day", 26)).toBeNull();
  });

  it("c. words that are nowhere return null", () => {
    expect(
      fixAcrossTwo(cues, "purple elephants", "pink elephants", 26)
    ).toBeNull();
  });

  it("d. a one-word replacement returns null", () => {
    expect(fixAcrossTwo(cues, "last 14", "fourteen", 26)).toBeNull();
  });

  it("e. too far away returns null", () => {
    expect(
      fixAcrossTwo(cues, "in the last 14 months", "and it lasted 14 months", 90)
    ).toBeNull();
  });

  it("f. case does not matter for finding", () => {
    const result = fixAcrossTwo(
      cues,
      "In The Last 14 Months",
      "and it lasted 14 months",
      26
    );
    expect(result).toEqual([
      { cueId: "c2", from: "in the last", to: "and it lasted" },
    ]);
  });

  it("g. cues given out of order give the same result", () => {
    const shuffled = [cues[2], cues[0], cues[3], cues[1]];
    const result = fixAcrossTwo(
      shuffled,
      "in the last 14 months",
      "and it lasted 14 months",
      26
    );
    expect(result).toEqual([
      { cueId: "c2", from: "in the last", to: "and it lasted" },
    ]);
  });
});

describe("captionsNear", () => {
  it("picks the cue at 26 and its next", () => {
    expect(captionsNear(cues, 26)).toBe(
      '"14 months which is" then "incredible."'
    );
  });

  it("picks the cue at 24.5 and its next", () => {
    expect(captionsNear(cues, 24.5)).toBe(
      '"every day in the last" then "14 months which is"'
    );
  });

  it("picks the first cue when none starts before atSec+0.5", () => {
    expect(captionsNear(cues, 5)).toBe(
      '"this filter was used" then "every day in the last"'
    );
  });

  it("returns empty string for no cues", () => {
    expect(captionsNear([], 3)).toBe("");
  });
});

import { describe, it, expect } from "vitest";
import { planTrimToWords, contractionVariants } from "@/lib/chat/trimToWords";
import { applyChanges } from "@/lib/chat/applyChanges";
import { createProject, createClip } from "@/lib/models/project";
import type { VideoProject, Clip, CaptionCue } from "@/lib/models/project";

function makeClip(name: string, inPoint: number, outPoint: number, speed = 1): Clip {
  const c = createClip({
    assetId: `asset-${name}`,
    name,
    duration: outPoint,
    width: 1080,
    height: 1920,
    hasAudio: true,
  });
  c.inPoint = inPoint;
  c.outPoint = outPoint;
  c.speed = speed;
  return c;
}

function makeProject(cues: CaptionCue[]): VideoProject {
  const clips = [makeClip("c1", 0, 6), makeClip("c2", 0, 5), makeClip("c3", 0, 12)];
  return createProject({ clips, cues });
}

const cues: CaptionCue[] = [
  {
    id: "cue1",
    start: 0,
    end: 1.4,
    text: "with it However, I",
    words: [
      { text: "with", start: 0.0, end: 0.3 },
      { text: "it", start: 0.3, end: 0.5 },
      { text: "However,", start: 0.6, end: 1.1 },
      { text: "I", start: 1.15, end: 1.35 },
    ],
  },
  {
    id: "cue2",
    start: 1.45,
    end: 4.4,
    text: "just noticed the smell",
    words: [
      { text: "just", start: 1.45, end: 1.8 },
      { text: "noticed", start: 1.8, end: 2.4 },
      { text: "the", start: 2.5, end: 2.7 },
      { text: "smell", start: 2.7, end: 3.4 },
    ],
  },
  {
    id: "cue3",
    start: 4.45,
    end: 5.8,
    text: "I was like, what?",
    words: [
      { text: "I", start: 4.45, end: 4.6 },
      { text: "was", start: 4.6, end: 4.9 },
      { text: "like,", start: 4.9, end: 5.3 },
      { text: "what?", start: 5.3, end: 5.75 },
    ],
  },
  {
    id: "cue4",
    start: 11.05,
    end: 12.2,
    text: "smells catty here.",
    words: [
      { text: "smells", start: 11.05, end: 11.5 },
      { text: "catty", start: 11.5, end: 11.9 },
      { text: "here.", start: 11.9, end: 12.2 },
    ],
  },
  {
    id: "cue5",
    start: 12.5,
    end: 14.8,
    text: "It doesn't smell like cats",
    words: [
      { text: "It", start: 12.5, end: 12.7 },
      { text: "doesn't", start: 12.7, end: 13.1 },
      { text: "smell", start: 13.1, end: 13.5 },
      { text: "like", start: 13.5, end: 13.8 },
      { text: "cats", start: 13.8, end: 14.4 },
    ],
  },
];

const project = makeProject(cues);

const ctx = {
  project,
  must: null as { start: number; end: number } | null,
  toSec: (v: unknown) => (typeof v === "number" ? v : null),
  clock: (s: number) => s.toFixed(2),
};

describe("planTrimToWords", () => {
  it("a: start_on finds the phrase and cuts before it", () => {
    const result = planTrimToWords({ type: "trim_to_words", start_on: "I just noticed" }, ctx);
    expect(result.changes).toHaveLength(1);
    expect(result.changes[0].type).toBe("cut_words");
    expect(result.refused).toHaveLength(0);
    const change = result.changes[0];
    if (change.type !== "cut_words") throw new Error("expected cut_words");
    expect(change.ranges).toHaveLength(1);
    expect(change.ranges[0].from).toBe(0);
    expect(change.ranges[0].to).toBeGreaterThanOrEqual(1.1);
    expect(change.ranges[0].to).toBeLessThanOrEqual(1.13);
    expect(change.summary.startsWith('Clip 1 starts on "I just noticed"')).toBe(true);
  });

  it("b: end_after when the clip already ends after the phrase", () => {
    const result = planTrimToWords({ type: "trim_to_words", end_after: "I was like, what?" }, ctx);
    expect(result.changes).toHaveLength(0);
    expect(result.refused).toContain('The clip already ends after "I was like, what?".');
  });

  it("c: start_on in clip 3", () => {
    const result = planTrimToWords({ type: "trim_to_words", start_on: "It doesn't smell like cats" }, ctx);
    expect(result.changes).toHaveLength(1);
    const change = result.changes[0];
    if (change.type !== "cut_words") throw new Error("expected cut_words");
    expect(change.ranges).toHaveLength(1);
    expect(change.ranges[0].from).toBe(11);
    expect(change.ranges[0].to).toBeGreaterThanOrEqual(12.3);
    expect(change.ranges[0].to).toBeLessThanOrEqual(12.48);
    expect(change.summary.startsWith("Clip 3 starts on")).toBe(true);
  });

  it("d: start_on and end_after produce two ranges", () => {
    const result = planTrimToWords(
      { type: "trim_to_words", start_on: "just noticed", end_after: "the smell" },
      ctx
    );
    expect(result.changes).toHaveLength(1);
    const change = result.changes[0];
    if (change.type !== "cut_words") throw new Error("expected cut_words");
    expect(change.ranges).toHaveLength(2);
    expect(change.ranges[1].from).toBeGreaterThanOrEqual(3.42);
    expect(change.ranges[1].from).toBeLessThanOrEqual(3.6);
    expect(change.ranges[1].to).toBe(6);
    expect(change.summary).toContain('starts on "just noticed"');
    expect(change.summary).toContain('ends after "the smell"');
  });

  it("e: phrase not found", () => {
    const result = planTrimToWords({ type: "trim_to_words", start_on: "purple elephants" }, ctx);
    expect(result.changes).toHaveLength(0);
    expect(result.refused).toContain('I could not find "purple elephants" in the captions.');
  });

  it("f: ambiguous phrase without at gives refusal; with at picks nearest", () => {
    const noAt = planTrimToWords({ type: "trim_to_words", start_on: "smell" }, ctx);
    expect(noAt.changes).toHaveLength(0);
    expect(noAt.refused).toContain('"smell" is said 2 times. Say where, for example at 0:34.');

    const withAt = planTrimToWords({ type: "trim_to_words", start_on: "smell", at: 13 }, ctx);
    expect(withAt.changes).toHaveLength(1);
    const change = withAt.changes[0];
    if (change.type !== "cut_words") throw new Error("expected cut_words");
    expect(change.summary.startsWith("Clip 3")).toBe(true);
  });

  it("g: must overlap drops the range", () => {
    const ctxMust = { ...ctx, must: { start: 0.5, end: 1.2 } };
    const result = planTrimToWords({ type: "trim_to_words", start_on: "just noticed" }, ctxMust);
    expect(result.changes).toHaveLength(0);
    expect(result.refused.some((r) => r.startsWith("That would cut the line your video is about"))).toBe(true);
  });

  it("h: no fields gives refusal; no cues gives refusal", () => {
    const noFields = planTrimToWords({ type: "trim_to_words" }, ctx);
    expect(noFields.refused).toContain("Say the words the clip should start on or end after.");

    const noCues = makeProject([]);
    const ctxNoCues = { ...ctx, project: noCues };
    const result = planTrimToWords({ type: "trim_to_words", start_on: "hello" }, ctxNoCues);
    expect(result.refused).toContain("There are no captions to search yet.");
  });

  it("i: start_on long form matches short-form caption and summary uses the caption form", () => {
    const long = planTrimToWords(
      { type: "trim_to_words", start_on: "It does not smell like cats" },
      ctx
    );
    const short = planTrimToWords(
      { type: "trim_to_words", start_on: "It doesn't smell like cats" },
      ctx
    );
    expect(long.changes).toHaveLength(1);
    expect(short.changes).toHaveLength(1);
    const longChange = long.changes[0];
    const shortChange = short.changes[0];
    if (longChange.type !== "cut_words" || shortChange.type !== "cut_words") {
      throw new Error("expected cut_words");
    }
    expect(longChange.ranges).toEqual(shortChange.ranges);
    expect(longChange.summary).toContain('"It doesn\'t smell like cats"');
  });

  it("j: phrase in no form is refused with the producer's wording", () => {
    const result = planTrimToWords(
      { type: "trim_to_words", start_on: "It does not taste like fish" },
      ctx
    );
    expect(result.changes).toHaveLength(0);
    expect(result.refused).toContain(
      'I could not find "It does not taste like fish" in the captions.'
    );
  });

  it("k: contractionVariants examples", () => {
    expect(contractionVariants("It does not smell like cats")).toEqual([
      "It doesn't smell like cats",
    ]);
    expect(contractionVariants("it doesn't smell")).toEqual(["it does not smell"]);
    expect(contractionVariants("I just noticed")).toEqual([]);
    const first = contractionVariants("I am sure it is not")[0];
    expect(first).toContain("I'm");
  });
});

describe("cut edges sit on the word boundary", () => {
  const edgeCues: CaptionCue[] = [
    {
      id: "e1",
      start: 4.24,
      end: 5.86,
      text: "and I was like what have",
      words: [
        { text: "and", start: 4.24, end: 4.34 },
        { text: "I", start: 4.34, end: 4.46 },
        { text: "was", start: 4.46, end: 4.60 },
        { text: "like", start: 4.60, end: 4.84 },
        { text: "what", start: 4.84, end: 5.74 },
        { text: "have", start: 5.74, end: 5.86 },
      ],
    },
    {
      id: "e2",
      start: 5.86,
      end: 6.0,
      text: "they",
      words: [
        { text: "they", start: 5.86, end: 6.00 },
      ],
    },
  ];

  const edgeProject = makeProject(edgeCues);
  const edgeCtx = {
    project: edgeProject,
    must: null as { start: number; end: number } | null,
    toSec: (v: unknown) => (typeof v === "number" ? v : null),
    clock: (s: number) => s.toFixed(2),
  };

  it("1: end_after cuts from the end of the last quoted word to the clip end", () => {
    const result = planTrimToWords({ type: "trim_to_words", end_after: "I was like what" }, edgeCtx);
    expect(result.changes).toHaveLength(1);
    const change = result.changes[0];
    if (change.type !== "cut_words") throw new Error("expected cut_words");
    expect(change.ranges).toHaveLength(1);
    expect(change.ranges[0].from).toBeCloseTo(5.74, 2);
    expect(change.ranges[0].to).toBeCloseTo(6, 2);
  });

  it("2: start_on cuts from the clip start to the start of the first quoted word", () => {
    const result = planTrimToWords({ type: "trim_to_words", start_on: "I was like what" }, edgeCtx);
    expect(result.changes).toHaveLength(1);
    const change = result.changes[0];
    if (change.type !== "cut_words") throw new Error("expected cut_words");
    expect(change.ranges).toHaveLength(1);
    expect(change.ranges[0].from).toBeCloseTo(0, 2);
    expect(change.ranges[0].to).toBeCloseTo(4.34, 2);
  });

  it("3: applying the end_after cut removes cut words from captions", () => {
    const result = planTrimToWords({ type: "trim_to_words", end_after: "I was like what" }, edgeCtx);
    const change = result.changes[0];
    if (change.type !== "cut_words") throw new Error("expected cut_words");
    const draft = structuredClone(edgeProject);
    applyChanges(draft, [change]);
    const joined = draft.cues.map((c) => c.text).join(" ");
    expect(joined).not.toMatch(/\bhave\b/);
    expect(joined).not.toMatch(/\bthey\b/);
    expect(joined).toMatch(/\bwhat\b/);
  });

  it("4: applying the start_on cut removes cut words from captions", () => {
    const result = planTrimToWords({ type: "trim_to_words", start_on: "I was like what" }, edgeCtx);
    const change = result.changes[0];
    if (change.type !== "cut_words") throw new Error("expected cut_words");
    const draft = structuredClone(edgeProject);
    applyChanges(draft, [change]);
    const joined = draft.cues.map((c) => c.text).join(" ");
    expect(joined).not.toMatch(/\band\b/);
    expect(draft.cues[0].text.startsWith("I")).toBe(true);
  });
});


import { describe, expect, it } from "vitest";
import { planCutPart, type CutPartCtx } from "@/lib/chat/cutPart";
import { createProject, createClip } from "@/lib/models/project";
import type { CaptionCue, Clip, VideoProject } from "@/lib/models/project";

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

function makeCtx(
  forProject: VideoProject,
  must: { start: number; end: number } | null = null
): CutPartCtx {
  return {
    project: forProject,
    must,
    toSec: (v: unknown) => (typeof v === "number" ? v : null),
    clock: (s: number) => s.toFixed(2),
  };
}

const ctx = makeCtx(project);

function expectNear(actual: number, expected: number): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(0.1);
}

function singleRange(result: ReturnType<typeof planCutPart>) {
  expect(result.refused).toEqual([]);
  expect(result.changes).toHaveLength(1);
  const change = result.changes[0];
  expect(change.type).toBe("cut_words");
  if (change.type !== "cut_words") throw new Error("expected cut_words");
  expect(change.ranges).toHaveLength(1);
  return { change, range: change.ranges[0] };
}

describe("planCutPart", () => {
  it("cuts a part in the middle from its first quoted word to its last", () => {
    const result = planCutPart(
      { type: "cut_part", start_on: "just noticed", end_after: "the smell" },
      ctx
    );
    const { change, range } = singleRange(result);
    expect(change.type).toBe("cut_words");
    expectNear(range.from, 1.45);
    expectNear(range.to, 3.4);
  });

  it("writes the summary with a trimmed about, and without one when absent or blank", () => {
    const withAbout = planCutPart(
      {
        type: "cut_part",
        start_on: "  just noticed  ",
        end_after: "  the smell  ",
        about: "  the smell  ",
      },
      ctx
    );
    expect(singleRange(withAbout).change.summary).toBe(
      'Cut the part about the smell (1.43 to 3.42): "just noticed … the smell"'
    );

    const noAbout = planCutPart(
      { type: "cut_part", start_on: "just noticed", end_after: "the smell" },
      ctx
    );
    expect(singleRange(noAbout).change.summary).toBe(
      'Cut from "just noticed" to "the smell" (1.43 to 3.42)'
    );

    const blankAbout = planCutPart(
      { type: "cut_part", start_on: "just noticed", end_after: "the smell", about: "   " },
      ctx
    );
    expect(singleRange(blankAbout).change.summary).toBe(
      'Cut from "just noticed" to "the smell" (1.43 to 3.42)'
    );
  });

  it("caps about at 60 characters", () => {
    const result = planCutPart(
      {
        type: "cut_part",
        start_on: "just noticed",
        end_after: "the smell",
        about: "x".repeat(70),
      },
      ctx
    );
    expect(singleRange(result).change.summary).toBe(
      `Cut the part about ${"x".repeat(60)} (1.43 to 3.42): "just noticed … the smell"`
    );
  });

  it("allows the same sentence as start_on and end_after and cuts it once", () => {
    const phrase = "just noticed the smell";
    const result = planCutPart(
      { type: "cut_part", start_on: phrase, end_after: phrase },
      ctx
    );
    const { change, range } = singleRange(result);
    expect(change.ranges).toHaveLength(1);
    expectNear(range.from, 1.45);
    expectNear(range.to, 3.4);
  });

  it("uses at to choose among repeated start words", () => {
    const seen: unknown[] = [];
    const ctxAt: CutPartCtx = {
      ...ctx,
      toSec: (v: unknown) => {
        seen.push(v);
        return typeof v === "number" ? v : null;
      },
    };
    const result = planCutPart(
      { type: "cut_part", start_on: "smell", end_after: "like cats", at: 13 },
      ctxAt
    );
    const { range } = singleRange(result);
    expectNear(range.from, 13.1);
    expectNear(range.to, 14.4);
    expect(seen).toContain(13);

    const withoutAt = planCutPart(
      { type: "cut_part", start_on: "smell", end_after: "like cats" },
      ctx
    );
    expect(withoutAt.changes).toHaveLength(0);
    expect(withoutAt.refused).toContain(
      '"smell" is said 2 times. Say where, for example at 0:34.'
    );
  });

  it('finds "doesn\'t" when asked for "does not"', () => {
    const result = planCutPart(
      { type: "cut_part", start_on: "It does not smell", end_after: "like cats" },
      ctx
    );
    const { range } = singleRange(result);
    expectNear(range.from, 12.5);
    expectNear(range.to, 14.4);
  });

  it("refuses when start_on or end_after is missing or invalid", () => {
    const missingStart = planCutPart({ type: "cut_part", end_after: "the smell" }, ctx);
    expect(missingStart.changes).toHaveLength(0);
    expect(missingStart.refused).toContain(
      "Say the first and the last words of the part to cut."
    );

    const missingEnd = planCutPart({ type: "cut_part", start_on: "just noticed" }, ctx);
    expect(missingEnd.changes).toHaveLength(0);
    expect(missingEnd.refused).toContain(
      "Say the first and the last words of the part to cut."
    );

    const tooLong = planCutPart(
      { type: "cut_part", start_on: "a".repeat(201), end_after: "the smell" },
      ctx
    );
    expect(tooLong.changes).toHaveLength(0);
    expect(tooLong.refused).toContain(
      "Say the first and the last words of the part to cut."
    );
  });

  it("refuses a phrase that is not in the captions", () => {
    const result = planCutPart(
      { type: "cut_part", start_on: "purple elephants", end_after: "the smell" },
      ctx
    );
    expect(result.changes).toHaveLength(0);
    expect(result.refused).toContain(
      'I could not find "purple elephants" in the captions.'
    );
  });

  it("refuses when the end phrase is only said before the start phrase", () => {
    const result = planCutPart(
      { type: "cut_part", start_on: "I was like, what?", end_after: "just noticed" },
      ctx
    );
    expect(result.changes).toHaveLength(0);
    expect(result.refused).toContain(
      'I could not find "just noticed" after "I was like, what?".'
    );
  });

  it("refuses a cut longer than 70% of the video", () => {
    const longCues: CaptionCue[] = [
      {
        id: "long-cue",
        start: 0,
        end: 14.4,
        text: "first middle last",
        words: [
          { text: "first", start: 0, end: 0.6 },
          { text: "middle", start: 7, end: 7.6 },
          { text: "last", start: 13.8, end: 14.4 },
        ],
      },
    ];
    const longProject = createProject({
      clips: [makeClip("long", 0, 15)],
      cues: longCues,
    });
    const result = planCutPart(
      { type: "cut_part", start_on: "first", end_after: "last" },
      makeCtx(longProject)
    );
    expect(result.changes).toHaveLength(0);
    expect(result.refused).toContain(
      "That would cut most of the video. Say which parts to keep instead."
    );
  });

  it("refuses when there are no captions", () => {
    const noCaptions = makeProject([]);
    const result = planCutPart(
      { type: "cut_part", start_on: "just noticed", end_after: "the smell" },
      makeCtx(noCaptions)
    );
    expect(result.changes).toHaveLength(0);
    expect(result.refused).toContain("There are no captions to search yet.");
  });

  it("refuses a cut that overlaps the promise line", () => {
    const result = planCutPart(
      { type: "cut_part", start_on: "just noticed", end_after: "the smell" },
      makeCtx(project, { start: 1, end: 2 })
    );
    expect(result.changes).toHaveLength(0);
    expect(result.refused).toContain(
      "That would cut the line your video is about (said from 1.00 to 2.00). Change the promise card first if you want that."
    );

    const clear = planCutPart(
      { type: "cut_part", start_on: "just noticed", end_after: "the smell" },
      makeCtx(project, { start: 4, end: 5 })
    );
    expect(singleRange(clear).range.from).toBeLessThan(2);
  });

  it("refuses a part shorter than 0.2 s", () => {
    const tinyCues: CaptionCue[] = [
      {
        id: "tiny",
        start: 1,
        end: 1.1,
        text: "hi",
        words: [{ text: "hi", start: 1, end: 1.1 }],
      },
    ];
    const tinyProject = createProject({
      clips: [makeClip("tiny-clip", 0, 10)],
      cues: tinyCues,
    });
    const result = planCutPart(
      { type: "cut_part", start_on: "hi", end_after: "hi" },
      makeCtx(tinyProject)
    );
    expect(result.changes).toHaveLength(0);
    expect(result.refused).toContain("That part is too short to cut.");
  });

  it("never throws on malformed input", () => {
    const bad = planCutPart(
      { type: "cut_part", start_on: 12, end_after: null },
      ctx
    );
    expect(bad.changes).toHaveLength(0);
    expect(bad.refused).toContain(
      "Say the first and the last words of the part to cut."
    );

    const throwingCtx: CutPartCtx = {
      ...ctx,
      toSec: () => {
        throw new Error("bad time");
      },
    };
    expect(() =>
      planCutPart(
        { type: "cut_part", start_on: "just noticed", end_after: "the smell" },
        throwingCtx
      )
    ).not.toThrow();
  });

  it("snaps cut edges to joins in silence", () => {
    const clips: Clip[] = [
      { ...createClip({ assetId: "a", name: "c1", duration: 7.16, width: 1080, height: 1920, hasAudio: true }), id: "c1", inPoint: 4, outPoint: 11.16, speed: 1 },
      { ...createClip({ assetId: "a", name: "c2", duration: 0.37, width: 1080, height: 1920, hasAudio: true }), id: "c2", inPoint: 11.63, outPoint: 12, speed: 1 },
      { ...createClip({ assetId: "a", name: "c3", duration: 5, width: 1080, height: 1920, hasAudio: true }), id: "c3", inPoint: 24, outPoint: 29, speed: 1 },
      { ...createClip({ assetId: "a", name: "c4", duration: 0.19, width: 1080, height: 1920, hasAudio: true }), id: "c4", inPoint: 50, outPoint: 50.19, speed: 1 },
      { ...createClip({ assetId: "a", name: "c5", duration: 14.34, width: 1080, height: 1920, hasAudio: true }), id: "c5", inPoint: 50.47, outPoint: 64.81, speed: 1 },
    ];
    const cues: CaptionCue[] = [
      {
        id: "cue1",
        start: 6.64,
        end: 8.77,
        text: "smell bad. We have odor spreads evenly.",
        words: [
          { text: "smell", start: 6.64, end: 6.96 },
          { text: "bad.", start: 6.96, end: 7.01 },
          { text: "We", start: 7.31, end: 7.45 },
          { text: "have", start: 7.45, end: 7.53 },
          { text: "odor", start: 7.53, end: 7.57 },
          { text: "spreads", start: 7.57, end: 8.03 },
          { text: "evenly.", start: 8.03, end: 8.77 },
        ],
      },
      {
        id: "cue2",
        start: 12.23,
        end: 14.33,
        text: "currently dollars. We will now introduce",
        words: [
          { text: "currently", start: 12.23, end: 12.53 },
          { text: "dollars.", start: 12.53, end: 12.57 },
          { text: "We", start: 12.87, end: 13.03 },
          { text: "will", start: 13.03, end: 13.23 },
          { text: "now", start: 13.23, end: 13.79 },
          { text: "introduce", start: 13.79, end: 14.33 },
        ],
      },
    ];
    const project = createProject({ clips, cues });
    const result = planCutPart(
      { type: "cut_part", start_on: "We have odor spreads", end_after: "dollars." },
      makeCtx(project)
    );
    const { range } = singleRange(result);
    expectNear(range.from, 7.16);
    expectNear(range.to, 12.72);
  });

  function fivePieceProject(): VideoProject {
    const clips: Clip[] = [
      { ...createClip({ assetId: "a", name: "c1", duration: 7.16, width: 1080, height: 1920, hasAudio: true }), id: "c1", inPoint: 4, outPoint: 11.16, speed: 1 },
      { ...createClip({ assetId: "a", name: "c2", duration: 0.37, width: 1080, height: 1920, hasAudio: true }), id: "c2", inPoint: 11.63, outPoint: 12, speed: 1 },
      { ...createClip({ assetId: "a", name: "c3", duration: 5, width: 1080, height: 1920, hasAudio: true }), id: "c3", inPoint: 24, outPoint: 29, speed: 1 },
      { ...createClip({ assetId: "a", name: "c4", duration: 0.19, width: 1080, height: 1920, hasAudio: true }), id: "c4", inPoint: 50, outPoint: 50.19, speed: 1 },
      { ...createClip({ assetId: "a", name: "c5", duration: 14.34, width: 1080, height: 1920, hasAudio: true }), id: "c5", inPoint: 50.47, outPoint: 64.81, speed: 1 },
    ];
    const cues: CaptionCue[] = [
      {
        id: "cue1",
        start: 6.64,
        end: 8.77,
        text: "smell bad. We have odor spreads evenly.",
        words: [
          { text: "smell", start: 6.64, end: 6.96 },
          { text: "bad.", start: 6.96, end: 7.01 },
          { text: "We", start: 7.31, end: 7.45 },
          { text: "have", start: 7.45, end: 7.53 },
          { text: "odor", start: 7.53, end: 7.57 },
          { text: "spreads", start: 7.57, end: 8.03 },
          { text: "evenly.", start: 8.03, end: 8.77 },
        ],
      },
      {
        id: "cue2",
        start: 12.23,
        end: 14.33,
        text: "currently dollars. We will now introduce",
        words: [
          { text: "currently", start: 12.23, end: 12.53 },
          { text: "dollars.", start: 12.53, end: 12.57 },
          { text: "We", start: 12.87, end: 13.03 },
          { text: "will", start: 13.03, end: 13.23 },
          { text: "now", start: 13.23, end: 13.79 },
          { text: "introduce", start: 13.79, end: 14.33 },
        ],
      },
    ];
    return createProject({ clips, cues });
  }

  it("cuts between kept lines using after and before", () => {
    const result = planCutPart(
      { type: "cut_part", after: "smell bad.", before: "We will now introduce" },
      makeCtx(fivePieceProject())
    );
    const { range } = singleRange(result);
    expectNear(range.from, 7.16);
    expectNear(range.to, 12.72);
  });

  it("uses after with an explicit end_after", () => {
    const result = planCutPart(
      { type: "cut_part", after: "smell bad.", end_after: "dollars." },
      makeCtx(fivePieceProject())
    );
    const { range } = singleRange(result);
    expectNear(range.from, 7.16);
    expectNear(range.to, 12.72);
  });

  it("refuses when the kept lines are already next to each other", () => {
    const result = planCutPart(
      { type: "cut_part", after: "dollars.", before: "We will now" },
      makeCtx(fivePieceProject())
    );
    expect(result.changes).toHaveLength(0);
    expect(result.refused).toContain(
      "Those two lines are already next to each other."
    );
  });

  it("does not snap edges when there are no joins", () => {
    const clips: Clip[] = [
      { ...createClip({ assetId: "a", name: "c1", duration: 27.06, width: 1080, height: 1920, hasAudio: true }), id: "c1", inPoint: 0, outPoint: 27.06, speed: 1 },
    ];
    const cues: CaptionCue[] = [
      {
        id: "cue1",
        start: 6.64,
        end: 8.77,
        text: "smell bad. We have odor spreads evenly.",
        words: [
          { text: "smell", start: 6.64, end: 6.96 },
          { text: "bad.", start: 6.96, end: 7.01 },
          { text: "We", start: 7.31, end: 7.45 },
          { text: "have", start: 7.45, end: 7.53 },
          { text: "odor", start: 7.53, end: 7.57 },
          { text: "spreads", start: 7.57, end: 8.03 },
          { text: "evenly.", start: 8.03, end: 8.77 },
        ],
      },
      {
        id: "cue2",
        start: 12.23,
        end: 14.33,
        text: "currently dollars. We will now introduce",
        words: [
          { text: "currently", start: 12.23, end: 12.53 },
          { text: "dollars.", start: 12.53, end: 12.57 },
          { text: "We", start: 12.87, end: 13.03 },
          { text: "will", start: 13.03, end: 13.23 },
          { text: "now", start: 13.23, end: 13.79 },
          { text: "introduce", start: 13.79, end: 14.33 },
        ],
      },
    ];
    const project = createProject({ clips, cues });
    const result = planCutPart(
      { type: "cut_part", start_on: "We have odor spreads", end_after: "dollars." },
      makeCtx(project)
    );
    const { range } = singleRange(result);
    expect(range.from).toBeGreaterThan(7.2);
    expect(range.to).toBeLessThan(12.7);
  });
});

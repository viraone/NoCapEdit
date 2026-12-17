import { describe, it, expect } from "vitest";
import { createClip, createProject, type CaptionCue } from "@/lib/models/project";
import { applySmooth } from "@/lib/coach/smoothJoins";
import type { JoinReport } from "@/lib/coach/roughJoins";

const clip = (id: string, duration: number, extra: Partial<ReturnType<typeof createClip>> = {}) => ({
  ...createClip({ assetId: extra.assetId ?? "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  ...extra,
});

const cue = (id: string, start: number, end: number, words?: [string, number, number][]): CaptionCue =>
  ({
    id,
    text: words ? words.map((w) => w[0]).join(" ") : id,
    start,
    end,
    ...(words ? { words: words.map(([text, s, e]) => ({ text, start: s, end: e })) } : {}),
  }) as CaptionCue;

describe("applySmooth", () => {
  it("tight-start adjusts inPoint and ripples cues", () => {
    const p = createProject({ name: "t" });
    p.clips = [
      clip("A", 10, { assetId: "a" }),
      clip("B", 10, { assetId: "b", inPoint: 5, outPoint: 15 }),
      clip("C", 10, { assetId: "c" }),
    ];
    p.cues = [
      cue("c1", 2, 3), // inside A
      cue("c2", 12, 13), // inside B (timeline 10-20)
      cue("c3", 25, 26), // inside C (timeline 20-30)
    ];

    const reports: JoinReport[] = [
      {
        join: 1,
        at: 10,
        issues: [{ kind: "tight-start", clipId: "B", early: 0.2 }],
      },
    ];

    const count = applySmooth(p, reports);
    expect(count).toBe(1);

    const B = p.clips.find((c) => c.id === "B")!;
    expect(B.inPoint).toBeCloseTo(4.8, 3);

    const c1 = p.cues.find((c) => c.id === "c1")!;
    expect(c1.start).toBeCloseTo(2, 2);
    expect(c1.end).toBeCloseTo(3, 2);

    const c2 = p.cues.find((c) => c.id === "c2")!;
    expect(c2.start).toBeCloseTo(12.2, 2);
    expect(c2.end).toBeCloseTo(13.2, 2);

    const c3 = p.cues.find((c) => c.id === "c3")!;
    expect(c3.start).toBeCloseTo(25.2, 2);
    expect(c3.end).toBeCloseTo(26.2, 2);
  });

  it("tight-end adjusts outPoint and ripples cues", () => {
    const p = createProject({ name: "t" });
    p.clips = [
      clip("A", 20, { assetId: "a", inPoint: 0, outPoint: 10 }),
      clip("B", 10, { assetId: "b" }),
    ];
    p.cues = [
      cue("c1", 2, 3), // inside A
      cue("c2", 12, 13), // inside B (timeline 10-20)
    ];

    const reports: JoinReport[] = [
      {
        join: 1,
        at: 10,
        issues: [{ kind: "tight-end", clipId: "A", later: 0.15 }],
      },
    ];

    const count = applySmooth(p, reports);
    expect(count).toBe(1);

    const A = p.clips.find((c) => c.id === "A")!;
    expect(A.outPoint).toBeCloseTo(10.15, 3);

    const c1 = p.cues.find((c) => c.id === "c1")!;
    expect(c1.start).toBeCloseTo(2, 2);
    expect(c1.end).toBeCloseTo(3, 2);

    const c2 = p.cues.find((c) => c.id === "c2")!;
    expect(c2.start).toBeCloseTo(12.15, 2);
    expect(c2.end).toBeCloseTo(13.15, 2);
  });

  it("skips clips with speed != 1", () => {
    const p = createProject({ name: "t" });
    p.clips = [
      clip("A", 10, { assetId: "a", speed: 2 }),
      clip("B", 10, { assetId: "b" }),
    ];
    p.cues = [cue("c1", 12, 13)];

    const reports: JoinReport[] = [
      {
        join: 1,
        at: 10,
        issues: [{ kind: "tight-start", clipId: "A", early: 0.2 }],
      },
    ];

    const count = applySmooth(p, reports);
    expect(count).toBe(0);
    expect(p.clips[0].inPoint).toBe(0);
  });

  it("merges tiny captions", () => {
    const p = createProject({ name: "t" });
    p.clips = [clip("A", 10)];
    p.cues = [
      cue("c1", 1, 2, [["one", 1, 1.5]]),
      cue("c2", 2, 3, [["two", 2, 2.5]]),
      cue("c3", 3, 4, [["three", 3, 3.5]]),
      cue("c4", 5, 6),
    ];

    const reports: JoinReport[] = [
      {
        join: 1,
        at: 5,
        issues: [{ kind: "tiny-captions", groups: [["c1", "c2", "c3"]] }],
      },
    ];

    const count = applySmooth(p, reports);
    expect(count).toBe(1);

    expect(p.cues.length).toBe(2);
    const merged = p.cues.find((c) => c.id === "c1")!;
    expect(merged.text).toBe("one two three");
    expect(merged.start).toBe(1);
    expect(merged.end).toBe(4);
    expect(merged.words?.map((w) => w.text)).toEqual(["one", "two", "three"]);

    expect(p.cues.find((c) => c.id === "c2")).toBeUndefined();
    expect(p.cues.find((c) => c.id === "c3")).toBeUndefined();
  });

  it("merges tiny captions with missing ids", () => {
    const p = createProject({ name: "t" });
    p.clips = [clip("A", 10)];
    p.cues = [
      cue("c1", 1, 2, [["one", 1, 1.5]]),
      cue("c2", 2, 3, [["two", 2, 2.5]]),
      cue("c4", 5, 6),
    ];

    const reports: JoinReport[] = [
      {
        join: 1,
        at: 5,
        issues: [{ kind: "tiny-captions", groups: [["c1", "c2", "c3"]] }],
      },
    ];

    const count = applySmooth(p, reports);
    expect(count).toBe(1);

    expect(p.cues.length).toBe(2);
    const merged = p.cues.find((c) => c.id === "c1")!;
    expect(merged.text).toBe("one two");
    expect(merged.start).toBe(1);
    expect(merged.end).toBe(3);
    expect(merged.words?.map((w) => w.text)).toEqual(["one", "two"]);
  });

  it("skips tiny captions group with only one remaining cue", () => {
    const p = createProject({ name: "t" });
    p.clips = [clip("A", 10)];
    p.cues = [
      cue("c1", 1, 2, [["one", 1, 1.5]]),
      cue("c4", 5, 6),
    ];

    const reports: JoinReport[] = [
      {
        join: 1,
        at: 5,
        issues: [{ kind: "tiny-captions", groups: [["c1", "c2", "c3"]] }],
      },
    ];

    const count = applySmooth(p, reports);
    expect(count).toBe(0);
    expect(p.cues.length).toBe(2);
  });

  it("clamps inPoint and outPoint", () => {
    const p = createProject({ name: "t" });
    p.clips = [
      clip("A", 10, { inPoint: 0.1, outPoint: 9.9 }),
    ];
    p.cues = [];

    const reports: JoinReport[] = [
      {
        join: 1,
        at: 0,
        issues: [
          { kind: "tight-start", clipId: "A", early: 0.2 },
          { kind: "tight-end", clipId: "A", later: 0.2 },
        ],
      },
    ];

    const count = applySmooth(p, reports);
    expect(count).toBe(2);

    const A = p.clips.find((c) => c.id === "A")!;
    expect(A.inPoint).toBe(0);
    expect(A.outPoint).toBe(10);
  });

  it("crossfade for a picture jump", () => {
    const p = createProject({ name: "t" });
    p.clips = [
      clip("A", 10, { assetId: "a" }),
      clip("B", 10, { assetId: "b" }),
      clip("C", 10, { assetId: "c" }),
    ];
    p.cues = [
      cue("c1", 2, 3), // inside A
      cue("c2", 25, 26), // inside C (timeline 20-30)
    ];

    const reports: JoinReport[] = [
      {
        join: 1,
        at: 10,
        issues: [{ kind: "picture-jump", clipId: "A", diff: 0.18 }],
      },
    ];

    const count = applySmooth(p, reports);
    expect(count).toBe(1);

    const A = p.clips.find((c) => c.id === "A")!;
    expect(A.transition).toEqual({ type: "fade", duration: 0.2 });

    const c1 = p.cues.find((c) => c.id === "c1")!;
    expect(c1.start).toBeCloseTo(2, 2);
    expect(c1.end).toBeCloseTo(3, 2);

    const c2 = p.cues.find((c) => c.id === "c2")!;
    expect(c2.start).toBeCloseTo(24.8, 2);
    expect(c2.end).toBeCloseTo(25.8, 2);
  });

  it("leaves a clip that already has a transition alone", () => {
    const p = createProject({ name: "t" });
    p.clips = [
      clip("A", 10, { assetId: "a", transition: { type: "wipeleft", duration: 0.5 } }),
      clip("B", 10, { assetId: "b" }),
      clip("C", 10, { assetId: "c" }),
    ];
    p.cues = [cue("c1", 2, 3)];

    const reports: JoinReport[] = [
      {
        join: 1,
        at: 10,
        issues: [{ kind: "picture-jump", clipId: "A", diff: 0.18 }],
      },
    ];

    const count = applySmooth(p, reports);
    expect(count).toBe(0);

    const A = p.clips.find((c) => c.id === "A")!;
    expect(A.transition).toEqual({ type: "wipeleft", duration: 0.5 });
  });

  it("ignores picture-jump on the last clip", () => {
    const p = createProject({ name: "t" });
    p.clips = [
      clip("A", 10, { assetId: "a" }),
      clip("B", 10, { assetId: "b" }),
      clip("C", 10, { assetId: "c" }),
    ];
    p.cues = [cue("c1", 2, 3)];

    const reports: JoinReport[] = [
      {
        join: 2,
        at: 20,
        issues: [{ kind: "picture-jump", clipId: "C", diff: 0.18 }],
      },
    ];

    const count = applySmooth(p, reports);
    expect(count).toBe(0);

    const C = p.clips.find((c) => c.id === "C")!;
    expect(C.transition.type).toBe("none");
  });
});

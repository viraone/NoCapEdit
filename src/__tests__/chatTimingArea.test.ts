import { describe, it, expect } from "vitest";
import { createProject, createClip, type UpperClip } from "@/lib/models/project";
import { planTiming, applyTiming, upperLines, type TimingChange } from "@/lib/chat/areas/timingArea";

const clip = (id: string, duration: number, extra = {}) => ({
  ...createClip({ assetId: "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  ...extra,
});

const piece = (id: string, start: number, duration: number, extra = {}): UpperClip => ({
  clip: clip(id, duration, extra),
  start,
});

const makeProject = () => {
  const p = createProject({ name: "t" });
  p.clips = [clip("A", 20)];
  p.cues = [
    {
      id: "a",
      start: 10.65,
      end: 11.45,
      text: "for three cats.",
    },
    {
      id: "b",
      start: 11.6,
      end: 12.07,
      text: "I'm a big fan.",
      words: [
        { text: "I'm", start: 11.6, end: 11.72 },
        { text: "a", start: 11.72, end: 11.78 },
        { text: "big", start: 11.78, end: 11.9 },
        { text: "fan.", start: 11.9, end: 12.07 },
      ],
    },
    {
      id: "c",
      start: 12.12,
      end: 13.27,
      text: "We have two litter boxes.",
    },
  ];
  p.uppers = [
    piece("u_pinkbox", 3.5, 3.4),
    piece("u_pinkbox2", 11.4, 2.5),
  ];
  return p;
};

const changeOf = (r: ReturnType<typeof planTiming>): TimingChange => {
  if (!r || !("change" in r)) {
    throw new Error("no change planned");
  }
  return r.change;
};

describe("planTiming caption_time", () => {
  it("plans a full span move for cue b", () => {
    const p = makeProject();
    const r = planTiming(p, {
      type: "caption_time",
      words: "I'm a big fan.",
      at: "0:11.6",
      from: "0:16.85",
      to: "0:17.55",
    });
    const c = changeOf(r);
    expect(c.type).toBe("caption_time");
    expect((c as { cueIds: string[] }).cueIds).toEqual(["b"]);
    expect((c as { from?: number }).from).toBeCloseTo(16.85);
    expect((c as { to?: number }).to).toBeCloseTo(17.55);
    expect(applyTiming(p, c)).toBe(true);
    const cueB = p.cues.find((x) => x.id === "b")!;
    expect(cueB.start).toBeCloseTo(16.85);
    expect(cueB.end).toBeCloseTo(17.55);
    for (const w of cueB.words!) {
      expect(w.start).toBeGreaterThanOrEqual(16.85 - 1e-6);
      expect(w.end).toBeLessThanOrEqual(17.55 + 1e-6);
    }
    const starts = p.cues.map((x) => x.start);
    expect(starts).toEqual([...starts].sort((x, y) => x - y));
    expect(p.cues[p.cues.length - 1].id).toBe("b");
  });

  it("changes only the end when only to is given", () => {
    const p = makeProject();
    const r = planTiming(p, {
      type: "caption_time",
      words: "for three cats.",
      to: "0:12.07",
    });
    const c = changeOf(r);
    expect(applyTiming(p, c)).toBe(true);
    const cueA = p.cues.find((x) => x.id === "a")!;
    expect(cueA.start).toBeCloseTo(10.65);
    expect(cueA.end).toBeCloseTo(12.07);
  });

  it("picks the nearest cue by time when words are not given", () => {
    const p = makeProject();
    const r = planTiming(p, {
      type: "caption_time",
      at: "0:12.2",
      to: "0:13.5",
    });
    const c = changeOf(r);
    expect((c as { cueIds: string[] }).cueIds).toEqual(["c"]);
  });

  it("refuses when neither from nor to is given", () => {
    const p = makeProject();
    const r = planTiming(p, {
      type: "caption_time",
      words: "for three cats.",
    });
    expect(r).toEqual({ refused: "Say when the caption should start or end." });
  });

  it("refuses when to <= from", () => {
    const p = makeProject();
    const r = planTiming(p, {
      type: "caption_time",
      words: "for three cats.",
      from: "0:12",
      to: "0:11",
    });
    expect(r).toEqual({ refused: "The caption would end before it starts." });
  });

  it("refuses when words and time match nothing", () => {
    const p = makeProject();
    const r = planTiming(p, {
      type: "caption_time",
      words: "zebra",
      at: "0:30",
      from: "0:31",
    });
    expect(r).toEqual({ refused: "There is no caption with those words or at that time." });
  });

  it("apply returns false when nothing changes", () => {
    const p = makeProject();
    const r = planTiming(p, {
      type: "caption_time",
      words: "for three cats.",
      from: "0:10.65",
      to: "0:11.45",
    });
    const c = changeOf(r);
    expect(applyTiming(p, c)).toBe(false);
  });
});

describe("upperLines", () => {
  it("gives two lines starting with - U1 and - U2", () => {
    const p = makeProject();
    const lines = upperLines(p);
    expect(lines).toHaveLength(2);
    expect(lines[0].startsWith("- U1 ")).toBe(true);
    expect(lines[1].startsWith("- U2 ")).toBe(true);
  });
});

describe("planTiming upper_time", () => {
  it("moves U2 to 12.07", () => {
    const p = makeProject();
    const r = planTiming(p, {
      type: "upper_time",
      piece: "U2",
      from: "0:12.07",
    });
    const c = changeOf(r);
    expect(applyTiming(p, c)).toBe(true);
    const sorted = [...p.uppers!].sort((a, b) => a.start - b.start);
    expect(sorted[1].start).toBeCloseTo(12.07);
  });

  it("clamps U2 to 6.9 when moved to 5 (no overlap)", () => {
    const p = makeProject();
    const r = planTiming(p, {
      type: "upper_time",
      piece: "U2",
      from: "0:05",
    });
    const c = changeOf(r);
    expect(applyTiming(p, c)).toBe(true);
    const sorted = [...p.uppers!].sort((a, b) => a.start - b.start);
    expect(sorted[1].start).toBeCloseTo(6.9);
  });

  it("refuses an unknown piece number", () => {
    const p = makeProject();
    const r = planTiming(p, {
      type: "upper_time",
      piece: "U7",
      from: "0:05",
    });
    expect(r).toEqual({ refused: "There is no top-track piece with that number." });
  });

  it("refuses when from is missing", () => {
    const p = makeProject();
    const r = planTiming(p, {
      type: "upper_time",
      piece: "U2",
    });
    expect(r).toEqual({ refused: "Say when the top-track piece should start." });
  });
});

describe("planTiming other types", () => {
  it("returns null for an unknown type", () => {
    const p = makeProject();
    expect(planTiming(p, { type: "nope" })).toBeNull();
  });
});

import { describe, it, expect } from "vitest";
import { buildShotList, summarizeShotList, MIN_SHOT_SECONDS } from "@/lib/multiclip/shotList";
import type { SoundReport, LineUp } from "@/lib/multiclip/types";
import type { PictureResult } from "@/lib/multiclip/readPicture";
import { assignJobs } from "@/lib/multiclip/pictureReport";
import { coverage, covers } from "@/lib/multiclip/shotRules";

function mk(overrides: Partial<SoundReport> = {}): SoundReport {
  return {
    recordings: [
      { clipIds: ["cam", "tight"], voiceDb: 0, quietDb: 0, cleanDb: 0, laughDb: 0, peak: 0, strip: [] },
      { clipIds: ["phone"], voiceDb: 0, quietDb: 0, cleanDb: 0, laughDb: 0, peak: 0, strip: [] },
    ],
    words: 0,
    laughs: 1,
    quieterDb: 0,
    start: 0,
    end: 100,
    moments: [],
    longest: null,
    best: null,
    quietest: null,
    ...overrides,
  };
}

function mkPic(id: string, width: number, height: number, H: number): PictureResult {
  return {
    picture: {
      id,
      width,
      height,
      light: 0.5,
      performer: { x: 0.5, top: 0.2, height: H, wholeBody: true, frame: 0 },
    },
    face: "",
    frame: "",
    hdr: false,
    fps: 24,
  };
}

const cam = mkPic("cam", 1920, 1080, 0.55);
const tight = mkPic("tight", 1920, 1080, 0.8);
const phone = mkPic("phone", 3840, 2160, 0.3);

const defaultLineUp: LineUp = {
  referenceId: "cam",
  offsets: { cam: 0, tight: 0, phone: 0 },
  unmatched: [],
};

const defaultDurations: Record<string, number> = { cam: 600, tight: 600, phone: 600 };

describe("buildShotList", () => {
  it("assigns jobs correctly for the test pictures", () => {
    const angles = assignJobs([cam.picture, tight.picture, phone.picture]);
    const jobs = Object.fromEntries(angles.map((a) => [a.id, a.job]));
    expect(jobs.cam).toBe("main");
    expect(jobs.tight).toBe("close");
    expect(jobs.phone).toBe("crop");
  });

  it("all three clips, no laughs", () => {
    const result = buildShotList({
      report: mk(),
      pictures: [cam, tight, phone],
      lineUp: defaultLineUp,
      durations: defaultDurations,
    });
    expect(result.start).toBe(0);
    expect(result.end).toBe(100);
    expect(result.shots.length).toBe(5);
    expect(result.shots[0]).toMatchObject({ start: 0, end: 30, clipId: "cam", job: "main" });
    expect(result.shots[1]).toMatchObject({ start: 30, end: 37, clipId: "tight", job: "close" });
    expect(result.shots[2]).toMatchObject({ start: 37, end: 67, clipId: "cam", job: "main" });
    expect(result.shots[3]).toMatchObject({ start: 67, end: 74, clipId: "phone", job: "crop" });
    expect(result.shots[3].crop).not.toBeNull();
    expect(result.shots[3].crop!.w).toBeCloseTo(0.5);
    expect(result.shots[4]).toMatchObject({ start: 74, end: 100, clipId: "cam", job: "main" });
    for (let i = 1; i < result.shots.length; i++) {
      expect(result.shots[i].start).toBeCloseTo(result.shots[i - 1].end);
    }
    for (const s of result.shots) {
      if (!s.uncovered) {
        expect(s.end - s.start).toBeGreaterThanOrEqual(MIN_SHOT_SECONDS - 0.01);
      }
    }
  });

  it("only cam", () => {
    const result = buildShotList({
      report: mk(),
      pictures: [cam],
      lineUp: { referenceId: "cam", offsets: { cam: 0 }, unmatched: [] },
      durations: { cam: 600 },
    });
    expect(result.shots.length).toBe(1);
    expect(result.shots[0]).toMatchObject({ start: 0, end: 100, clipId: "cam", job: "main" });
  });

  it("cam starts late", () => {
    const result = buildShotList({
      report: mk(),
      pictures: [cam, tight],
      lineUp: { referenceId: "cam", offsets: { cam: 40, tight: 0 }, unmatched: [] },
      durations: { cam: 600, tight: 600 },
    });
    expect(result.shots.length).toBe(4);
    expect(result.shots[0]).toMatchObject({ start: 0, end: 40, clipId: "tight", job: "close" });
    expect(result.shots[1]).toMatchObject({ start: 40, end: 67, clipId: "cam", job: "main" });
    expect(result.shots[2]).toMatchObject({ start: 67, end: 74, clipId: "tight", job: "close" });
    expect(result.shots[3]).toMatchObject({ start: 74, end: 100, clipId: "cam", job: "main" });
    for (let i = 1; i < result.shots.length; i++) {
      expect(result.shots[i].start).toBeCloseTo(result.shots[i - 1].end);
    }
    for (const s of result.shots) {
      if (!s.uncovered) {
        expect(s.end - s.start).toBeGreaterThanOrEqual(MIN_SHOT_SECONDS - 0.01);
      }
    }
  });

  it("unmatched tight is not used", () => {
    const result = buildShotList({
      report: mk(),
      pictures: [cam, tight],
      lineUp: { referenceId: "cam", offsets: { cam: 0, tight: 0 }, unmatched: ["tight"] },
      durations: { cam: 600, tight: 600 },
    });
    for (const s of result.shots) {
      expect(s.clipId).not.toBe("tight");
    }
  });

  it("sound words/laughs/mixLaughs", () => {
    const result = buildShotList({
      report: mk(),
      pictures: [cam, tight, phone],
      lineUp: defaultLineUp,
      durations: { cam: 600, tight: 500, phone: 600 },
    });
    expect(result.words).toBe("cam");
    expect(result.laughs).toBe("phone");
    expect(result.mixLaughs).toBe(true);

    const result2 = buildShotList({
      report: mk({ laughs: 0 }),
      pictures: [cam, tight, phone],
      lineUp: defaultLineUp,
      durations: defaultDurations,
    });
    expect(result2.mixLaughs).toBe(false);
  });

  it("no pictures, fallback to backup", () => {
    const result = buildShotList({
      report: mk(),
      pictures: [],
      lineUp: { referenceId: "a", offsets: { a: 0 }, unmatched: [] },
      durations: { a: 600 },
    });
    expect(result.shots.length).toBe(1);
    expect(result.shots[0]).toMatchObject({ start: 0, end: 100, clipId: "a", job: "backup", crop: null });
  });

  it("span override", () => {
    const result = buildShotList({
      report: mk(),
      pictures: [cam, tight, phone],
      lineUp: defaultLineUp,
      durations: defaultDurations,
      span: { start: 20, end: 70 },
    });
    expect(result.start).toBe(20);
    expect(result.end).toBe(70);
    expect(result.shots[0].start).toBeCloseTo(20);
    expect(result.shots[result.shots.length - 1].end).toBeCloseTo(70);
  });

  it("big laugh moment keeps contiguity and coverage", () => {
    const result = buildShotList({
      report: mk({ moments: [{ start: 40, end: 50 }] }),
      pictures: [cam, tight, phone],
      lineUp: defaultLineUp,
      durations: defaultDurations,
    });
    for (let i = 1; i < result.shots.length; i++) {
      expect(result.shots[i].start).toBeCloseTo(result.shots[i - 1].end);
    }
    expect(result.shots[0].start).toBeCloseTo(0);
    expect(result.shots[result.shots.length - 1].end).toBeCloseTo(100);
    for (const s of result.shots) {
      if (!s.uncovered) {
        expect(s.end - s.start).toBeGreaterThanOrEqual(MIN_SHOT_SECONDS - 0.01);
      }
    }
  });

  it("crowd shot uses the wide angle", () => {
    const wide = mkPic("wide", 1920, 1080, 0.35);
    const angles = assignJobs([cam.picture, tight.picture, phone.picture, wide.picture]);
    const jobs = Object.fromEntries(angles.map((a) => [a.id, a.job]));
    expect(jobs.wide).toBe("wide");

    const result = buildShotList({
      report: mk({ moments: [{ start: 40, end: 50 }] }),
      pictures: [cam, tight, phone, wide],
      lineUp: { referenceId: "cam", offsets: { cam: 0, tight: 0, phone: 0, wide: 0 }, unmatched: [] },
      durations: { cam: 600, tight: 600, phone: 600, wide: 600 },
    });
    const wideShot = result.shots.find((s) => s.clipId === "wide" && s.job === "wide");
    expect(wideShot).toBeDefined();
    expect(wideShot!.start).toBeCloseTo(40);
    expect(wideShot!.end).toBeCloseTo(50);
    expect(result.shots[0].start).toBeCloseTo(0);
    expect(result.shots[result.shots.length - 1].end).toBeCloseTo(100);
    for (let i = 1; i < result.shots.length; i++) {
      expect(result.shots[i].start).toBeCloseTo(result.shots[i - 1].end);
    }
  });

  it("summarizeShotList all three clips no laughs", () => {
    const result = buildShotList({
      report: mk(),
      pictures: [cam, tight, phone],
      lineUp: defaultLineUp,
      durations: defaultDurations,
    });
    const summary = summarizeShotList(result);
    expect(summary.switches).toBe(4);
    expect(summary.seconds.main).toBeCloseTo(86);
    expect(summary.seconds.close).toBeCloseTo(7);
    expect(summary.seconds.crop).toBeCloseTo(7);
    expect(summary.percent.main).toBe(86);
    expect(summary.percent.close).toBe(7);
    expect(summary.percent.crop).toBe(7);
    expect(summary.uncoveredSeconds).toBe(0);
  });

  it("summarizeShotList empty list", () => {
    const summary = summarizeShotList({ start: 0, end: 0, shots: [], words: null, laughs: null, mixLaughs: false });
    expect(summary.switches).toBe(0);
    expect(summary.seconds).toEqual({});
    expect(summary.percent).toEqual({});
    expect(summary.uncoveredSeconds).toBe(0);
  });

  it("summarizeShotList uncovered seconds", () => {
    const summary = summarizeShotList({
      start: 0,
      end: 100,
      shots: [{ start: 0, end: 10, clipId: "cam", job: "main", crop: null, uncovered: true }],
      words: null,
      laughs: null,
      mixLaughs: false,
    });
    expect(summary.uncoveredSeconds).toBe(10);
  });

  it("a real-sized 13 minute set stays whole and calm", () => {
    const cam3 = mkPic("cam3", 1920, 1080, 0.67);
    const cam1 = mkPic("cam1", 1920, 1080, 0.55);
    const cam2 = mkPic("cam2", 1920, 1080, 0.42);
    const p2 = mkPic("p2", 3840, 2160, 0.32);
    const p1 = mkPic("p1", 1920, 1080, 0.30);

    const lineUp: LineUp = {
      referenceId: "cam1",
      offsets: { cam1: 0, cam2: 0, cam3: 0, p2: 25.49, p1: 31.02 },
      unmatched: [],
    };
    const durations: Record<string, number> = { cam1: 804, cam2: 804, cam3: 804, p2: 772, p1: 773 };

    const moments = [];
    for (let i = 0; i < 40; i++) {
      const start = 15 + i * 19.5;
      const end = start + 3 + (i % 5) * 2.5;
      moments.push({ start, end });
    }

    const report = mk({
      recordings: [
        { clipIds: ["cam1", "cam2", "cam3"], voiceDb: 0, quietDb: 0, cleanDb: 0, laughDb: 0, peak: 0, strip: [] },
        { clipIds: ["p2"], voiceDb: 0, quietDb: 0, cleanDb: 0, laughDb: 0, peak: 0, strip: [] },
        { clipIds: ["p1"], voiceDb: 0, quietDb: 0, cleanDb: 0, laughDb: 0, peak: 0, strip: [] },
      ],
      words: 0,
      laughs: 1,
      start: 0,
      end: 804,
      moments,
    });

    const list = buildShotList({
      report,
      pictures: [cam3, cam1, cam2, p2, p1],
      lineUp,
      durations,
    });

    expect(list.start).toBe(0);
    expect(list.end).toBe(804);

    expect(list.shots[0].start).toBeCloseTo(0, 2);
    expect(list.shots[list.shots.length - 1].end).toBeCloseTo(804, 2);
    for (let i = 1; i < list.shots.length; i++) {
      expect(list.shots[i].start).toBeCloseTo(list.shots[i - 1].end, 2);
    }

    for (const s of list.shots) {
      expect(s.uncovered).toBeFalsy();
    }

    for (const s of list.shots) {
      expect(covers(coverage(s.clipId, lineUp.offsets, durations), s.start, s.end)).toBe(true);
    }

    for (const s of list.shots) {
      expect(s.end - s.start).toBeGreaterThanOrEqual(MIN_SHOT_SECONDS);
    }

    expect(list.shots.length).toBeGreaterThan(20);
    expect(list.shots.length).toBeLessThan(120);

    expect(list.words).toBe("cam1");
    expect(list.laughs).toBe("p2");
    expect(list.mixLaughs).toBe(true);
  });
});

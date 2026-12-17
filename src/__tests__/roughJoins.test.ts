import { describe, it, expect } from "vitest";
import { findRoughJoins, type JoinPiece, type JoinCue, type PeakLike } from "@/lib/coach/roughJoins";

const PER_SECOND = 50;
const DURATION = 60;

function makePeaks(baseline: number, ranges: [number, number, number][]): PeakLike {
  const peaks = new Uint8Array(DURATION * PER_SECOND).fill(baseline);
  for (const [t0, t1, value] of ranges) {
    const i0 = Math.floor(t0 * PER_SECOND);
    const i1 = Math.ceil(t1 * PER_SECOND) - 1;
    for (let i = i0; i <= i1; i++) {
      if (i >= 0 && i < peaks.length) peaks[i] = value;
    }
  }
  return { peaks, perSecond: PER_SECOND };
}

const piece = (
  id: string,
  assetId: string,
  start: number,
  end: number,
  inPoint: number,
  outPoint: number,
  speed = 1
): JoinPiece => ({ id, assetId, start, end, inPoint, outPoint, speed });

const cue = (id: string, start: number, end: number, text: string): JoinCue => ({ id, start, end, text });

describe("findRoughJoins", () => {
  it("tight-start when clip b starts exactly when speech starts", () => {
    const peaks = makePeaks(30, [[10.0, 60, 170]]);
    const pieces = [
      piece("A", "a", 0, 10, 0, 10),
      piece("B", "a", 10, 20, 10.0, 20),
    ];
    const reports = findRoughJoins("a", pieces, peaks, []);
    expect(reports.length).toBe(1);
    const issue = reports[0].issues.find((i) => i.kind === "tight-start");
    expect(issue).toBeDefined();
    expect(issue!.kind).toBe("tight-start");
    expect((issue as { early: number }).early).toBeCloseTo(0.2, 2);
  });

  it("no tight-start when clip already starts in room tone", () => {
    const peaks = makePeaks(30, [[10.0, 60, 170]]);
    const pieces = [
      piece("A", "a", 0, 10, 0, 10),
      piece("B", "a", 10, 20, 9.5, 20),
    ];
    const reports = findRoughJoins("a", pieces, peaks, []);
    const issue = reports.flatMap((r) => r.issues).find((i) => i.kind === "tight-start");
    expect(issue).toBeUndefined();
  });

  it("no tight-start when loud before the cut (cannot be improved)", () => {
    const peaks = makePeaks(30, [[9.9, 60, 170]]);
    const pieces = [
      piece("A", "a", 0, 10, 0, 10),
      piece("B", "a", 10, 20, 10.0, 20),
    ];
    const reports = findRoughJoins("a", pieces, peaks, []);
    const issue = reports.flatMap((r) => r.issues).find((i) => i.kind === "tight-start");
    expect(issue).toBeUndefined();
  });

  it("tight-start early about 0.1 when room tone only from 9.9 to 10.0", () => {
    const peaks = makePeaks(30, [
      [0, 9.9, 170],
      [9.9, 10.0, 30],
      [10.0, 60, 170],
    ]);
    const pieces = [
      piece("A", "a", 0, 10, 0, 10),
      piece("B", "a", 10, 20, 10.0, 20),
    ];
    const reports = findRoughJoins("a", pieces, peaks, []);
    const issue = reports.flatMap((r) => r.issues).find((i) => i.kind === "tight-start");
    expect(issue).toBeDefined();
    expect((issue as { early: number }).early).toBeCloseTo(0.1, 1);
  });

  it("tight-end when clip a ends while speaking", () => {
    const peaks = makePeaks(30, [
      [0, 20.0, 170],
      [20.0, 60, 30],
    ]);
    const pieces = [
      piece("A", "a", 0, 20, 0, 20.0),
      piece("B", "a", 20, 30, 20, 30),
    ];
    const reports = findRoughJoins("a", pieces, peaks, []);
    const issue = reports.flatMap((r) => r.issues).find((i) => i.kind === "tight-end");
    expect(issue).toBeDefined();
    expect((issue as { later: number }).later).toBeCloseTo(0.15, 1);
  });

  it("no tight-end when clip a ends in silence", () => {
    const peaks = makePeaks(10, []);
    const pieces = [
      piece("A", "a", 0, 20, 0, 20.0),
      piece("B", "a", 20, 30, 20, 30),
    ];
    const reports = findRoughJoins("a", pieces, peaks, []);
    const issue = reports.flatMap((r) => r.issues).find((i) => i.kind === "tight-end");
    expect(issue).toBeUndefined();
  });

  it("no tight-end when speech continues after the cut", () => {
    const peaks = makePeaks(30, [[0, 60, 170]]);
    const pieces = [
      piece("A", "a", 0, 20, 0, 20.0),
      piece("B", "a", 20, 30, 20, 30),
    ];
    const reports = findRoughJoins("a", pieces, peaks, []);
    const issue = reports.flatMap((r) => r.issues).find((i) => i.kind === "tight-end");
    expect(issue).toBeUndefined();
  });

  it("no sound issues for speed 2 or another asset", () => {
    const peaks = makePeaks(30, [[10.0, 60, 170]]);
    const pieces = [
      piece("A", "a", 0, 10, 0, 10, 2),
      piece("B", "b", 10, 20, 10.0, 20),
    ];
    const reports = findRoughJoins("a", pieces, peaks, []);
    const soundIssues = reports.flatMap((r) => r.issues).filter((i) => i.kind !== "tiny-captions");
    expect(soundIssues.length).toBe(0);
  });

  it("peaks null -> only captions", () => {
    const pieces = [
      piece("A", "a", 0, 10, 0, 10),
      piece("B", "a", 10, 20, 10.0, 20),
    ];
    const reports = findRoughJoins("a", pieces, null, []);
    expect(reports.length).toBe(0);
  });

  it("tiny captions: five one-word cues near the join respect the 4-word rule", () => {
    const pieces = [
      piece("A", "a", 0, 10, 0, 10),
      piece("B", "a", 10, 20, 10, 20),
    ];
    const cues = [
      cue("c1", 9.0, 9.4, "one"),
      cue("c2", 9.4, 9.8, "two"),
      cue("c3", 9.8, 10.2, "three"),
      cue("c4", 10.2, 10.6, "four"),
      cue("c5", 10.6, 11.0, "five"),
    ];
    const reports = findRoughJoins("a", pieces, null, cues);
    expect(reports.length).toBe(1);
    const issue = reports[0].issues.find((i) => i.kind === "tiny-captions");
    expect(issue).toBeDefined();
    const groups = (issue as { groups: string[][] }).groups;
    expect(groups.length).toBeGreaterThan(0);
    for (const g of groups) {
      expect(g.length).toBeGreaterThanOrEqual(2);
      expect(g.length).toBeLessThanOrEqual(4);
    }
  });

  it("tiny captions: a gap over 0.3 s splits the run", () => {
    const pieces = [
      piece("A", "a", 0, 10, 0, 10),
      piece("B", "a", 10, 20, 10, 20),
    ];
    const cues = [
      cue("c1", 9.0, 9.4, "one"),
      cue("c2", 9.4, 9.8, "two"),
      cue("c3", 10.2, 10.6, "three"),
      cue("c4", 10.6, 11.0, "four"),
    ];
    const reports = findRoughJoins("a", pieces, null, cues);
    expect(reports.length).toBe(1);
    const issue = reports[0].issues.find((i) => i.kind === "tiny-captions");
    expect(issue).toBeDefined();
    const groups = (issue as { groups: string[][] }).groups;
    expect(groups.length).toBe(2);
    expect(groups[0]).toEqual(["c1", "c2"]);
    expect(groups[1]).toEqual(["c3", "c4"]);
  });
});

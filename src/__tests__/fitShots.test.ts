import { describe, it, expect } from "vitest";
import { fitShots } from "@/lib/coach/fitShots";

describe("fitShots", () => {
  it("splits into segments with no trimming", () => {
    const result = fitShots(61.85, 72.5, [66.23, 71.17]);
    expect(result).toHaveLength(3);
    expect(result[0].start).toBeCloseTo(61.85, 3);
    expect(result[0].end).toBeCloseTo(66.175, 3);
    expect(result[1].start).toBeCloseTo(66.222, 3);
    expect(result[1].end).toBeCloseTo(71.115, 3);
    expect(result[2].start).toBeCloseTo(71.162, 3);
    expect(result[2].end).toBeCloseTo(72.5, 3);
  });

  it("trims a sliver at the end", () => {
    const result = fitShots(61.85, 71.25, [66.23, 71.17]);
    expect(result).toHaveLength(2);
    expect(result[0].start).toBeCloseTo(61.85, 3);
    expect(result[0].end).toBeCloseTo(66.175, 3);
    expect(result[1].start).toBeCloseTo(66.222, 3);
    expect(result[1].end).toBeCloseTo(71.115, 3);
  });

  it("trims a sliver at the start", () => {
    const result = fitShots(10, 20, [10.1, 15]);
    expect(result).toHaveLength(2);
    expect(result[0].start).toBeCloseTo(10.092, 3);
    expect(result[0].end).toBeCloseTo(14.945, 3);
    expect(result[1].start).toBeCloseTo(14.992, 3);
    expect(result[1].end).toBeCloseTo(20, 3);
  });

  it("drops a cut too close to the previous kept edge", () => {
    const result = fitShots(10, 20, [15, 15.2]);
    expect(result).toHaveLength(2);
    expect(result[0].start).toBeCloseTo(10, 3);
    expect(result[0].end).toBeCloseTo(14.945, 3);
    expect(result[1].start).toBeCloseTo(14.992, 3);
    expect(result[1].end).toBeCloseTo(20, 3);
  });

  it("ignores cuts outside the range", () => {
    const result = fitShots(10, 20, [5, 25]);
    expect(result).toHaveLength(1);
    expect(result[0].start).toBeCloseTo(10, 3);
    expect(result[0].end).toBeCloseTo(20, 3);
  });

  it("returns one segment with no cuts", () => {
    const result = fitShots(10, 20, []);
    expect(result).toHaveLength(1);
    expect(result[0].start).toBeCloseTo(10, 3);
    expect(result[0].end).toBeCloseTo(20, 3);
  });
});

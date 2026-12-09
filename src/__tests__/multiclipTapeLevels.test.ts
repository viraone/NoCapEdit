import { describe, it, expect } from "vitest";
import {
  dbToGain,
  powerDb,
  gatedLevelDb,
  gainDbFor,
  softLimit,
  laughEnvelope,
} from "@/lib/multiclip/tapeLevels";

describe("dbToGain", () => {
  it("returns 1 for 0 dB", () => {
    expect(dbToGain(0)).toBeCloseTo(1);
  });

  it("returns 10 for 20 dB", () => {
    expect(dbToGain(20)).toBeCloseTo(10);
  });

  it("returns 0.1 for -20 dB", () => {
    expect(dbToGain(-20)).toBeCloseTo(0.1);
  });
});

describe("powerDb", () => {
  it("returns -20 for 0.01", () => {
    expect(powerDb(0.01)).toBeCloseTo(-20);
  });

  it("returns -120 for 0 (floor)", () => {
    expect(powerDb(0)).toBeCloseTo(-120);
  });
});

describe("gatedLevelDb", () => {
  it("returns -100 for empty input", () => {
    expect(gatedLevelDb([])).toBe(-100);
  });

  it("ignores blocks more than 30 dB under the max", () => {
    expect(gatedLevelDb([0.01, 0.01, 1e-8])).toBeCloseTo(-20);
  });

  it("keeps blocks within 30 dB of the max", () => {
    expect(gatedLevelDb([0.01, 1e-4])).toBeCloseTo(powerDb(0.00505), 2);
  });
});

describe("gainDbFor", () => {
  it("computes raw gain", () => {
    expect(gainDbFor(-30, -16)).toBe(14);
  });

  it("clamps to max boost", () => {
    expect(gainDbFor(-60, -16)).toBe(24);
  });

  it("computes negative gain", () => {
    expect(gainDbFor(0, -16)).toBe(-16);
  });

  it("clamps to max cut", () => {
    expect(gainDbFor(40, -16)).toBe(-24);
  });

  it("respects custom maxBoostDb", () => {
    expect(gainDbFor(-30, -16, 10)).toBe(10);
  });
});

describe("softLimit", () => {
  it("passes through values within threshold", () => {
    expect(softLimit(0.5)).toBe(0.5);
    expect(softLimit(-0.6)).toBe(-0.6);
  });

  it("compresses large positive values", () => {
    const result = softLimit(10);
    expect(result).toBeLessThanOrEqual(0.79);
    expect(result).toBeGreaterThan(0.78);
  });

  it("is odd-symmetric", () => {
    expect(softLimit(-10)).toBeCloseTo(-softLimit(10));
  });

  it("compresses 1.0 into (0.6, 0.79)", () => {
    const result = softLimit(1.0);
    expect(result).toBeGreaterThan(0.6);
    expect(result).toBeLessThan(0.79);
  });

  it("is increasing", () => {
    expect(softLimit(1.2)).toBeGreaterThan(softLimit(0.9));
  });
});

describe("laughEnvelope", () => {
  it("returns 1 inside range", () => {
    const env = laughEnvelope([{ start: 10, end: 20 }], 2);
    expect(env(15)).toBe(1);
    expect(env(10)).toBe(1);
    expect(env(20)).toBe(1);
  });

  it("fades linearly outside range", () => {
    const env = laughEnvelope([{ start: 10, end: 20 }], 2);
    expect(env(9)).toBeCloseTo(0.5);
    expect(env(21)).toBeCloseTo(0.5);
    expect(env(8)).toBe(0);
    expect(env(5)).toBe(0);
    expect(env(22.5)).toBe(0);
    expect(env(9.5)).toBeCloseTo(0.75);
  });

  it("returns 0 everywhere with no ranges", () => {
    const env = laughEnvelope([], 2);
    expect(env(0)).toBe(0);
    expect(env(100)).toBe(0);
  });

  it("handles two ranges with max gain", () => {
    const env = laughEnvelope([{ start: 10, end: 20 }, { start: 23, end: 30 }], 2);
    expect(env(21.5)).toBeCloseTo(0.25);
    expect(env(21)).toBeCloseTo(0.5);
  });

  it("handles overlapping ranges", () => {
    const env = laughEnvelope([{ start: 10, end: 20 }, { start: 15, end: 30 }], 2);
    expect(env(25)).toBe(1);
    expect(env(31)).toBeCloseTo(0.5);
  });

  it("handles unsorted input", () => {
    const ranges = [{ start: 23, end: 30 }, { start: 10, end: 20 }];
    const env = laughEnvelope(ranges, 2);
    expect(env(15)).toBe(1);
    expect(env(26)).toBe(1);
    expect(ranges[0].start).toBe(23);
  });

  it("handles fade 0", () => {
    const env = laughEnvelope([{ start: 10, end: 20 }], 0);
    expect(env(9.999)).toBe(0);
    expect(env(15)).toBe(1);
  });
});

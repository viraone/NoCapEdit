import { describe, expect, it } from "vitest";
import {
  gatedLevel,
  evenGains,
  duckGain,
  musicBed,
  encodeStereoWav,
  type Span,
} from "@/lib/recap/audioPolish";

const SR = 1000;

describe("gatedLevel", () => {
  it("computes about -6.02 dB with peak 0.5 for a constant 0.5 signal", () => {
    const samples = new Float32Array(400).fill(0.5);
    const level = gatedLevel(samples, SR);
    expect(level).not.toBeNull();
    expect(level!.db).toBeCloseTo(-6.02, 1);
    expect(level!.peak).toBeCloseTo(0.5, 6);
  });

  it("returns null for silence", () => {
    const samples = new Float32Array(400).fill(0);
    expect(gatedLevel(samples, SR)).toBeNull();
  });
});

describe("evenGains", () => {
  it("equalises two levels so db values match after gain", () => {
    const levels = [
      { db: -20, peak: 0.1 },
      { db: -10, peak: 0.1 },
    ];
    const gains = evenGains(levels);
    expect(gains.length).toBe(2);
    const db0 = levels[0].db + 20 * Math.log10(gains[0]);
    const db1 = levels[1].db + 20 * Math.log10(gains[1]);
    expect(db0).toBeCloseTo(db1, 6);
  });

  it("never lets gain * peak exceed 0.99", () => {
    const levels = [
      { db: -5, peak: 0.9 },
      { db: -30, peak: 0.01 },
    ];
    const gains = evenGains(levels);
    for (let i = 0; i < levels.length; i++) {
      expect(gains[i] * levels[i].peak).toBeLessThanOrEqual(0.99);
    }
  });

  it("returns all 1 when no non-null levels", () => {
    expect(evenGains([null, null])).toEqual([1, 1]);
  });
});

describe("duckGain", () => {
  const loud: Span[] = [{ start: 1, end: 2 }];

  it("returns high inside a loud span", () => {
    expect(duckGain(1.5, loud, 0.1, 0.8, 0.5)).toBeCloseTo(0.8, 6);
  });

  it("returns low far outside a loud span", () => {
    expect(duckGain(5, loud, 0.1, 0.8, 0.5)).toBeCloseTo(0.1, 6);
  });

  it("interpolates on the ramp", () => {
    // t=0.75 is 0.25 before start=1, d=0.25, ramp=0.5 -> halfway
    const g = duckGain(0.75, loud, 0.1, 0.8, 0.5);
    expect(g).toBeCloseTo(0.8 + (0.1 - 0.8) * (0.25 / 0.5), 6);
  });
});

describe("musicBed", () => {
  it("has the right length, is louder inside a loud span, and starts at 0", () => {
    const music = [new Float32Array(1000).fill(0.5)];
    const loud: Span[] = [{ start: 1, end: 2 }];
    const [left, right] = musicBed(music, SR, 3, loud);
    expect(left.length).toBe(3000);
    expect(right.length).toBe(3000);
    expect(left[0]).toBe(0);
    const inside = Math.abs(left[1500]);
    const outside = Math.abs(left[2500]);
    expect(inside).toBeGreaterThan(outside);
  });

  it("returns silence for empty music", () => {
    const [left, right] = musicBed([], SR, 1, []);
    expect(left.length).toBe(1000);
    expect(left[0]).toBe(0);
    expect(right[0]).toBe(0);
  });
});

describe("encodeStereoWav", () => {
  it("produces a blob of size 44 + n*4", () => {
    const n = 100;
    const left = new Float32Array(n).fill(0.1);
    const right = new Float32Array(n).fill(0.2);
    const blob = encodeStereoWav(left, right, SR);
    expect(blob.size).toBe(44 + n * 4);
  });
});

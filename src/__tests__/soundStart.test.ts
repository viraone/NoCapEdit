import { describe, expect, it } from "vitest";
import { soundStart } from "@/lib/chat/soundStart";

const RATE = 1000;

/** parts: [seconds, "sound" | "silence"] one after another. Sound is a sine of amplitude 0.3 at 100 Hz. */
function audio(parts: [number, "sound" | "silence"][]): Float32Array {
  const samples: number[] = [];
  let n = 0;
  for (const [seconds, kind] of parts) {
    const count = Math.round(seconds * RATE);
    for (let i = 0; i < count; i++) {
      if (kind === "sound") {
        samples.push(0.3 * Math.sin((2 * Math.PI * 100 * n) / RATE));
      } else {
        samples.push(0);
      }
      n++;
    }
  }
  return Float32Array.from(samples);
}

describe("soundStart", () => {
  it("moves back to where the sound begins", () => {
    const a = audio([[2, "silence"], [2, "sound"]]);
    expect(soundStart(a, RATE, 2.2)).toBeCloseTo(1.98, 2);
  });

  it("returns at when already in a pause", () => {
    const a = audio([[2, "silence"], [2, "sound"]]);
    expect(soundStart(a, RATE, 1.5)).toBeCloseTo(1.5, 2);
  });

  it("returns at when no pause within 0.5s", () => {
    const a = audio([[2, "silence"], [2, "sound"]]);
    expect(soundStart(a, RATE, 3.0)).toBeCloseTo(3.0, 2);
  });

  it("stops at the short gap", () => {
    const a = audio([[1, "sound"], [0.1, "silence"], [1.9, "sound"]]);
    expect(soundStart(a, RATE, 1.3)).toBeCloseTo(1.08, 2);
  });

  it("does not treat a two-window gap as a pause", () => {
    const a = audio([[1, "sound"], [0.04, "silence"], [1.96, "sound"]]);
    expect(soundStart(a, RATE, 1.3)).toBeCloseTo(1.3, 2);
  });

  it("returns at when the pause is further back than back allows", () => {
    const a = audio([[2, "silence"], [2, "sound"]]);
    expect(soundStart(a, RATE, 2.2, 0.1)).toBeCloseTo(2.2, 2);
  });

  it("returns at when too little audio", () => {
    expect(soundStart(new Float32Array(50), RATE, 0.5)).toBeCloseTo(0.5, 2);
  });

  it("never returns later than at or below 0", () => {
    const a = audio([[2, "silence"], [2, "sound"]]);
    const result = soundStart(a, RATE, 2.2);
    expect(result).toBeLessThanOrEqual(2.2);
    expect(result).toBeGreaterThanOrEqual(0);
  });
});

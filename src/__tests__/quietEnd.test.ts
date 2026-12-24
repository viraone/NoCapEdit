import { describe, expect, it } from "vitest";
import { quietAdd } from "@/lib/chat/quietEnd";

const RATE = 16000;
/** Stretches of [seconds, loudness] in a row. */
const sound = (...parts: [number, number][]) => Float32Array.from(parts.flatMap(([s, a]) => Array(Math.round(s * RATE)).fill(a)));

describe("how far an ending can go", () => {
  it("stops in the pause before the next sentence", () => {
    const s = sound([1, 0.1], [0.3, 0.001], [1, 0.1]);
    expect(quietAdd(s, RATE, 1, 0.75)).toBeCloseTo(0.25, 1);
  });
  it("takes all that was asked when it stays quiet", () => {
    expect(quietAdd(sound([1, 0.1], [2, 0.001]), RATE, 1, 0.75)).toBe(0.75);
  });
  it("lets a word that was cut short finish first", () => {
    const s = sound([1.2, 0.1], [0.4, 0.001], [1, 0.1]);
    expect(quietAdd(s, RATE, 1, 1)).toBeCloseTo(0.55, 1);
  });
});

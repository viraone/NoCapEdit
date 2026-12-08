import { describe, expect, it } from "vitest";
import { lineUp } from "@/lib/multiclip/lineUp";
import type { ClipSound } from "@/lib/multiclip/types";

const SAMPLE_RATE = 16000;
const SHOW_SECONDS = 20;
const SHOW_SAMPLES = SHOW_SECONDS * SAMPLE_RATE;

function makeNoise(seed: number, length: number): Float32Array {
  const out = new Float32Array(length);
  let s = seed >>> 0;
  for (let i = 0; i < length; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    out[i] = (s / 0xffffffff) * 2 - 1;
  }
  return out;
}

function makeClip(id: string, samples: Float32Array): ClipSound {
  return {
    id,
    duration: samples.length / SAMPLE_RATE,
    samples,
    peak: 1,
  };
}

describe("lineUp", () => {
  it("detects a late clip with correct offset", async () => {
    const showSamples = makeNoise(12345, SHOW_SAMPLES);
    const lateSamples = showSamples.slice(56000);
    // Add very slight noise to late clip
    for (let i = 0; i < lateSamples.length; i++) {
      lateSamples[i] += (Math.sin(i * 0.001) * 0.0001);
    }

    const show = makeClip("show", showSamples);
    const late = makeClip("late", lateSamples);

    const result = await lineUp([show, late]);

    expect(result.offsets.late).toBeDefined();
    expect(Math.abs(result.offsets.late! - 3.5)).toBeLessThan(0.002);
  });

  it("detects an early clip with correct offset", async () => {
    const showSamples = makeNoise(12345, SHOW_SAMPLES);
    const earlySamples = new Float32Array(32000 + SHOW_SAMPLES);
    earlySamples.set(showSamples, 32000);

    const show = makeClip("show", showSamples);
    const early = makeClip("early", earlySamples);

    const result = await lineUp([show, early]);

    expect(result.offsets.early).toBeDefined();
    expect(Math.abs(result.offsets.early! - (-2))).toBeLessThan(0.002);
  });

  it("marks unrelated clip as unmatched", async () => {
    const showSamples = makeNoise(12345, SHOW_SAMPLES);
    const lateSamples = showSamples.slice(56000);
    for (let i = 0; i < lateSamples.length; i++) {
      lateSamples[i] += (Math.sin(i * 0.001) * 0.0001);
    }
    const otherSamples = makeNoise(99999, SHOW_SAMPLES);

    const show = makeClip("show", showSamples);
    const late = makeClip("late", lateSamples);
    const other = makeClip("other", otherSamples);

    const result = await lineUp([show, late, other]);

    expect(result.unmatched).toEqual(["other"]);
    expect(result.offsets.other).toBeUndefined();
  });

  it("selects correct reference and marks other as unmatched when other is first", async () => {
    const showSamples = makeNoise(12345, SHOW_SAMPLES);
    const lateSamples = showSamples.slice(56000);
    for (let i = 0; i < lateSamples.length; i++) {
      lateSamples[i] += (Math.sin(i * 0.001) * 0.0001);
    }
    const otherSamples = makeNoise(99999, SHOW_SAMPLES);

    const other = makeClip("other", otherSamples);
    const show = makeClip("show", showSamples);
    const late = makeClip("late", lateSamples);

    const result = await lineUp([other, show, late]);

    expect(["show", "late"]).toContain(result.referenceId);
    expect(result.unmatched).toEqual(["other"]);
  });

  it("computes relative offsets correctly for late, show, and early", async () => {
    const showSamples = makeNoise(12345, SHOW_SAMPLES);
    const lateSamples = showSamples.slice(56000);
    for (let i = 0; i < lateSamples.length; i++) {
      lateSamples[i] += (Math.sin(i * 0.001) * 0.0001);
    }
    const earlySamples = new Float32Array(32000 + SHOW_SAMPLES);
    earlySamples.set(showSamples, 32000);

    const late = makeClip("late", lateSamples);
    const show = makeClip("show", showSamples);
    const early = makeClip("early", earlySamples);

    const result = await lineUp([late, show, early]);

    expect(result.offsets.late).toBeDefined();
    expect(result.offsets.show).toBeDefined();
    expect(result.offsets.early).toBeDefined();

    const lateDiff = result.offsets.late! - result.offsets.show!;
    const earlyDiff = result.offsets.early! - result.offsets.show!;

    expect(Math.abs(lateDiff - 3.5)).toBeLessThan(0.002);
    expect(Math.abs(earlyDiff - (-2))).toBeLessThan(0.002);
  });
});

import { describe, expect, it } from "vitest";
import { cueLead } from "@/lib/playback/cueLead";

describe("cueLead", () => {
  it("adds start lag to a small positive lead", () => {
    expect(cueLead(0.06, 4)).toBeCloseTo(0.11, 6);
  });

  it("returns start lag when music is in sync", () => {
    expect(cueLead(0, 4)).toBeCloseTo(0.05, 6);
  });

  it("clamps to zero when slightly behind", () => {
    expect(cueLead(-0.05, 4)).toBeCloseTo(0, 6);
  });

  it("clamps to zero when well behind", () => {
    expect(cueLead(-0.2, 4)).toBeCloseTo(0, 6);
  });

  it("clamps to max lead", () => {
    expect(cueLead(0.5, 4)).toBeCloseTo(0.25, 6);
  });

  it("clamps to quarter piece length", () => {
    expect(cueLead(0.1, 0.4)).toBeCloseTo(0.1, 6);
  });

  it("clamps to quarter piece length when larger", () => {
    expect(cueLead(0.2, 0.4)).toBeCloseTo(0.1, 6);
  });

  it("returns zero when no music", () => {
    expect(cueLead(null, 4)).toBeCloseTo(0, 6);
  });

  it("returns zero when musicAhead is NaN", () => {
    expect(cueLead(NaN, 4)).toBeCloseTo(0, 6);
  });

  it("returns zero when piece length is zero", () => {
    expect(cueLead(0.1, 0)).toBeCloseTo(0, 6);
  });
});

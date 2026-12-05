import { describe, expect, it } from "vitest";
import { stillTime } from "@/lib/phone/projectStill";

describe("stillTime", () => {
  it("returns the playhead unchanged when inside the video", () => {
    expect(stillTime(0, 12)).toBe(0);
    expect(stillTime(4.5, 12)).toBe(4.5);
  });

  it("keeps the playhead just inside the video at or past the end", () => {
    expect(stillTime(12, 12)).toBeCloseTo(11.95);
    expect(stillTime(99, 12)).toBeCloseTo(11.95);
  });

  it("returns 0 for a negative playhead", () => {
    expect(stillTime(-1, 12)).toBe(0);
  });

  it("returns 0 for a video shorter than 0.05s", () => {
    expect(stillTime(1, 0.01)).toBe(0);
  });

  it("returns 0 for NaN or Infinity inputs", () => {
    expect(stillTime(NaN, 12)).toBe(0);
    expect(stillTime(3, NaN)).toBe(0);
    expect(stillTime(3, Infinity)).toBe(0);
  });
});

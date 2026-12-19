import { describe, it, expect } from "vitest";
import { trackStart, trackClock } from "@/lib/audio/trackClock";

describe("trackStart", () => {
  it("returns startAt when it is a finite number above 0", () => {
    expect(trackStart({ startAt: 5 })).toBe(5);
  });

  it("returns 0 when startAt is missing", () => {
    expect(trackStart({})).toBe(0);
  });

  it("returns 0 when startAt is 0", () => {
    expect(trackStart({ startAt: 0 })).toBe(0);
  });

  it("returns 0 when startAt is negative", () => {
    expect(trackStart({ startAt: -3 })).toBe(0);
  });

  it("returns 0 when startAt is not finite", () => {
    expect(trackStart({ startAt: Infinity })).toBe(0);
    expect(trackStart({ startAt: NaN })).toBe(0);
  });
});

describe("trackClock", () => {
  it("returns null before the track starts", () => {
    expect(trackClock({ startAt: 5 }, 4, 20)).toBeNull();
  });

  it("returns time 0 at the start", () => {
    expect(trackClock({ startAt: 5 }, 5, 20)).toEqual({ time: 0, duration: 15 });
  });

  it("returns elapsed time after the start", () => {
    expect(trackClock({ startAt: 5 }, 12, 20)).toEqual({ time: 7, duration: 15 });
  });

  it("uses project time when there is no startAt", () => {
    expect(trackClock({}, 3, 20)).toEqual({ time: 3, duration: 20 });
  });
});

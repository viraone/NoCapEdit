import { describe, expect, it } from "vitest";
import { coverChecks, coverSummary } from "@/lib/coach/coverChecks";
import type { CoverInput } from "@/lib/coach/coverChecks";

function base(over: Partial<CoverInput>): CoverInput {
  return { title: "Unboxing filter", rect: { x0: 0.3, y0: 0.3, x1: 0.7, y1: 0.5 }, contrast: 4.5, face: null, ...over };
}

describe("coverChecks words", () => {
  it("two words good", () => {
    const c = coverChecks(base({ title: "Unboxing filter" }))[0];
    expect(c.id).toBe("words");
    expect(c.status).toBe("good");
    expect(c.measured).toBe("2 words");
  });
  it("one word singular", () => {
    const c = coverChecks(base({ title: "One" }))[0];
    expect(c.status).toBe("good");
    expect(c.measured).toBe("1 word");
  });
  it("too many words bad", () => {
    const c = coverChecks(base({ title: "Stop the litter box smell" }))[0];
    expect(c.status).toBe("bad");
    expect(c.measured).toBe("5 words");
  });
  it("no words unknown", () => {
    const c = coverChecks(base({ title: "   " }))[0];
    expect(c.status).toBe("unknown");
    expect(c.measured).toBe("No words yet");
  });
});

describe("coverChecks safe", () => {
  it("inside good", () => {
    const c = coverChecks(base({ rect: { x0: 0.3, y0: 0.3, x1: 0.7, y1: 0.5 } }))[1];
    expect(c.id).toBe("safe");
    expect(c.status).toBe("good");
  });
  it("bottom bad", () => {
    const c = coverChecks(base({ rect: { x0: 0.3, y0: 0.6, x1: 0.7, y1: 0.85 } }))[1];
    expect(c.status).toBe("bad");
    expect(c.measured).toBe("Reaches past the bottom of the safe area");
  });
  it("top and left bad", () => {
    const c = coverChecks(base({ rect: { x0: 0.05, y0: 0.05, x1: 0.7, y1: 0.5 } }))[1];
    expect(c.status).toBe("bad");
    expect(c.measured).toBe("Reaches past the top and left of the safe area");
  });
  it("null unknown", () => {
    const c = coverChecks(base({ rect: null }))[1];
    expect(c.status).toBe("unknown");
  });
});

describe("coverChecks readable", () => {
  it("good", () => {
    const c = coverChecks(base({ contrast: 4.5 }))[2];
    expect(c.id).toBe("readable");
    expect(c.status).toBe("good");
    expect(c.measured).toBe("Stands out (4.5 to 1)");
  });
  it("bad rounds", () => {
    const c = coverChecks(base({ contrast: 2.04 }))[2];
    expect(c.status).toBe("bad");
    expect(c.measured).toBe("Hard to read (2.0 to 1)");
  });
  it("null unknown", () => {
    const c = coverChecks(base({ contrast: null }))[2];
    expect(c.status).toBe("unknown");
  });
  it("exactly 3 good", () => {
    const c = coverChecks(base({ contrast: 3 }))[2];
    expect(c.status).toBe("good");
  });
});

describe("coverChecks face", () => {
  it("undefined unknown", () => {
    const c = coverChecks(base({ face: undefined }))[3];
    expect(c.id).toBe("face");
    expect(c.status).toBe("unknown");
  });
  it("null good", () => {
    const c = coverChecks(base({ face: null }))[3];
    expect(c.status).toBe("good");
  });
  it("overlap bad", () => {
    const c = coverChecks(base({ rect: { x0: 0.3, y0: 0.3, x1: 0.7, y1: 0.5 }, face: { x0: 0.4, y0: 0.3, x1: 0.6, y1: 0.45 } }))[3];
    expect(c.status).toBe("bad");
    expect(c.measured).toBe("Covers the face");
  });
  it("far good", () => {
    const c = coverChecks(base({ rect: { x0: 0.3, y0: 0.7, x1: 0.7, y1: 0.8 }, face: { x0: 0.3, y0: 0.1, x1: 0.7, y1: 0.3 } }))[3];
    expect(c.status).toBe("good");
    expect(c.measured).toBe("Clear of the face");
  });
  it("rect null unknown", () => {
    const c = coverChecks(base({ rect: null, face: { x0: 0.3, y0: 0.3, x1: 0.7, y1: 0.5 } }))[3];
    expect(c.status).toBe("unknown");
  });
});

describe("coverChecks order", () => {
  it("four checks in order", () => {
    const checks = coverChecks(base({}));
    expect(checks.map((c) => c.id)).toEqual(["words", "safe", "readable", "face"]);
  });
});

describe("coverSummary", () => {
  it("all good strong", () => {
    const checks = coverChecks(base({ title: "One", rect: { x0: 0.3, y0: 0.3, x1: 0.7, y1: 0.5 }, contrast: 4.5, face: null }));
    expect(coverSummary(checks)).toEqual({ passed: 4, total: 4, level: "strong" });
  });
  it("2 of 4 okay", () => {
    const checks = coverChecks(base({ title: "Stop the litter box smell", rect: { x0: 0.3, y0: 0.6, x1: 0.7, y1: 0.85 }, contrast: 4.5, face: null }));
    expect(coverSummary(checks)).toEqual({ passed: 2, total: 4, level: "okay" });
  });
  it("1 of 4 weak", () => {
    const checks = coverChecks(base({ title: "Stop the litter box smell", rect: { x0: 0.3, y0: 0.6, x1: 0.7, y1: 0.85 }, contrast: 1, face: null }));
    expect(coverSummary(checks)).toEqual({ passed: 1, total: 4, level: "weak" });
  });
  it("all unknown", () => {
    const checks = coverChecks(base({ title: "   ", rect: null, contrast: null, face: undefined }));
    expect(coverSummary(checks)).toEqual({ passed: 0, total: 0, level: "unknown" });
  });
  it("unknown not counted", () => {
    const checks = coverChecks(base({ title: "One", rect: null, contrast: null, face: undefined }));
    expect(coverSummary(checks)).toEqual({ passed: 1, total: 1, level: "strong" });
  });
});

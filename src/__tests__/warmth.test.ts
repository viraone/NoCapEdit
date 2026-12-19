import { describe, expect, it } from "vitest";
import { warmthGains } from "@/lib/color/warmth";
import { isNeutralLook, NEUTRAL_LOOK } from "@/lib/models/project";
import { lookFilters, type ClipInputPlan } from "@/lib/ffmpeg/filters";

function plan(look: unknown): ClipInputPlan {
  return { layout: { clip: { look } }, lutPath: null } as unknown as ClipInputPlan;
}

describe("warmthGains", () => {
  it("returns identity gains for 0 and undefined", () => {
    expect(warmthGains(0)).toEqual({ r: 1, g: 1, b: 1 });
    expect(warmthGains(undefined)).toEqual({ r: 1, g: 1, b: 1 });
  });

  it("scales red and blue gains by warmth", () => {
    const warm = warmthGains(1);
    expect(warm.r).toBeCloseTo(1.25);
    expect(warm.g).toBeCloseTo(1);
    expect(warm.b).toBeCloseTo(0.75);

    const cool = warmthGains(-1);
    expect(cool.r).toBeCloseTo(0.75);
    expect(cool.b).toBeCloseTo(1.25);

    const mild = warmthGains(0.4);
    expect(mild.r).toBeCloseTo(1.1);
    expect(mild.b).toBeCloseTo(0.9);
  });

  it("clamps warmth to the -1..1 range", () => {
    expect(warmthGains(5)).toEqual(warmthGains(1));
    expect(warmthGains(-5)).toEqual(warmthGains(-1));
  });
});

describe("isNeutralLook", () => {
  it("treats the neutral look and zero warmth as neutral", () => {
    expect(isNeutralLook(NEUTRAL_LOOK)).toBe(true);
    expect(isNeutralLook({ ...NEUTRAL_LOOK, warmth: 0 })).toBe(true);
  });

  it("treats non-zero warmth as not neutral", () => {
    expect(isNeutralLook({ ...NEUTRAL_LOOK, warmth: 0.3 })).toBe(false);
    expect(isNeutralLook({ ...NEUTRAL_LOOK, warmth: -0.3 })).toBe(false);
  });
});

describe("lookFilters", () => {
  it("returns no filters for the neutral look", () => {
    expect(lookFilters(plan(NEUTRAL_LOOK))).toEqual([]);
  });

  it("emits a colorchannelmixer filter for warmth", () => {
    const filters = lookFilters(plan({ ...NEUTRAL_LOOK, warmth: 0.4 }));
    expect(filters).toHaveLength(1);
    expect(filters[0]).toMatch(/^colorchannelmixer=rr=1\.1\d*:bb=0\.9\d*$/);
  });

  it("emits colorchannelmixer before eq when warmth and brightness are set", () => {
    const filters = lookFilters(plan({ ...NEUTRAL_LOOK, warmth: -0.4, brightness: 0.1 }));
    expect(filters).toHaveLength(2);
    expect(filters[0].startsWith("colorchannelmixer=rr=0.9")).toBe(true);
    expect(filters[1].startsWith("eq=brightness=0.1")).toBe(true);
  });

  it("emits only eq when brightness is set without warmth", () => {
    const filters = lookFilters(plan({ ...NEUTRAL_LOOK, brightness: 0.1 }));
    expect(filters).toHaveLength(1);
    expect(filters[0].startsWith("eq=")).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import {
  MAX_UPSCALE,
  WAIST_UP_SHOULDERS,
  ZOOM_LIMIT,
  SIZE_PERCENTILE,
  medianSize,
  percentileSize,
  waistUpZoom,
  FRAMING_PRESETS,
} from "@/lib/tracking/framing";

describe("waistUpZoom", () => {
  const frame = { width: 1080, height: 1920 };

  it("4K source, size 0.06: reaches the target", () => {
    const r = waistUpZoom({ size: 0.06, source: { width: 3840, height: 2160 }, frame });
    expect(r.wanted).toBeCloseTo(1.74, 2);
    expect(r.zoom).toBeCloseTo(1.74, 2);
    expect(r.capped).toBe(false);
  });

  it("1080p source, size 0.06: sharpness caps it", () => {
    const r = waistUpZoom({ size: 0.06, source: { width: 1920, height: 1080 }, frame });
    expect(r.wanted).toBeCloseTo(1.74, 2);
    expect(r.zoom).toBeCloseTo(1.41, 2);
    expect(r.capped).toBe(true);
  });

  it("4K source, size 0.2 (comic already big): never zooms out", () => {
    const r = waistUpZoom({ size: 0.2, source: { width: 3840, height: 2160 }, frame });
    expect(r.wanted).toBeCloseTo(0.52, 2);
    expect(r.zoom).toBe(1);
    expect(r.capped).toBe(false);
  });

  it("tiny comic on a 4K source: sharpness caps before the editor limit", () => {
    const r = waistUpZoom({ size: 0.005, source: { width: 3840, height: 2160 }, frame });
    expect(r.zoom).toBeCloseTo(2.81, 2);
    expect(r.capped).toBe(true);
  });

  it("portrait source into matching frame, size 0.15: reaches the target", () => {
    const r = waistUpZoom({ size: 0.15, source: { width: 1080, height: 1920 }, frame });
    expect(r.wanted).toBeCloseTo(2.2, 2);
    expect(r.zoom).toBeCloseTo(2.2, 2);
    expect(r.capped).toBe(false);
  });

  it("invalid sizes fall back to zoom 1", () => {
    const src = { width: 3840, height: 2160 };
    expect(waistUpZoom({ size: null, source: src, frame })).toEqual({ zoom: 1, wanted: 1, capped: false });
    expect(waistUpZoom({ size: 0, source: src, frame }).zoom).toBe(1);
    expect(waistUpZoom({ size: NaN, source: src, frame }).zoom).toBe(1);
    expect(waistUpZoom({ size: 0.06, source: { width: 0, height: 2160 }, frame })).toEqual({ zoom: 1, wanted: 1, capped: false });
    expect(waistUpZoom({ size: 0.06, source: src, frame: { width: 1080, height: 0 } })).toEqual({ zoom: 1, wanted: 1, capped: false });
  });

  it("honours a custom target", () => {
    const r = waistUpZoom({ size: 0.06, source: { width: 3840, height: 2160 }, frame, target: 0.5 });
    expect(r.wanted).toBeCloseTo(2.64, 2);
  });

  it("exposes the documented constants", () => {
    expect(WAIST_UP_SHOULDERS).toBe(0.33);
    expect(MAX_UPSCALE).toBe(2.5);
    expect(ZOOM_LIMIT).toBe(4);
  });
});

describe("FRAMING_PRESETS", () => {
  const source = { width: 1920, height: 1080 };
  const frame = { width: 1080, height: 1920 };

  it("has exactly the keys waist, full, wide", () => {
    expect(Object.keys(FRAMING_PRESETS).sort()).toEqual(["full", "waist", "wide"]);
  });

  it("waist preset gives the same zoom as calling waistUpZoom with no target", () => {
    const size = 0.1;
    const noTarget = waistUpZoom({ size, source, frame });
    const waist = waistUpZoom({ size, source, frame, target: FRAMING_PRESETS.waist.target });
    expect(waist.zoom).toBe(noTarget.zoom);
    expect(waist.wanted).toBe(noTarget.wanted);
    expect(waist.capped).toBe(noTarget.capped);
  });

  it("full preset gives a zoom <= waist's", () => {
    const size = 0.1;
    const waist = waistUpZoom({ size, source, frame, target: FRAMING_PRESETS.waist.target });
    const full = waistUpZoom({ size, source, frame, target: FRAMING_PRESETS.full.target });
    expect(full.zoom).toBeLessThanOrEqual(waist.zoom);
  });

  it("wide preset gives zoom exactly 1 and capped false for several sizes", () => {
    for (const size of [0.05, 0.1, 0.3]) {
      const r = waistUpZoom({ size, source, frame, target: FRAMING_PRESETS.wide.target });
      expect(r.zoom).toBe(1);
      expect(r.capped).toBe(false);
    }
  });
});

describe("medianSize", () => {
  const s = (size: number) => ({ size });

  it("returns null for an empty list", () => {
    expect(medianSize([])).toBeNull();
  });

  it("single value", () => {
    expect(medianSize([s(0.1)])).toBeCloseTo(0.1, 6);
  });

  it("odd count", () => {
    expect(medianSize([s(0.1), s(0.3), s(0.2)])).toBeCloseTo(0.2, 6);
  });

  it("even count averages the two middle values", () => {
    expect(medianSize([s(0.1), s(0.2), s(0.3), s(0.4)])).toBeCloseTo(0.25, 6);
  });

  it("ignores 0, NaN and negatives", () => {
    expect(medianSize([s(0), s(NaN), s(0.2)])).toBeCloseTo(0.2, 6);
    expect(medianSize([s(-1), s(0.2)])).toBeCloseTo(0.2, 6);
  });
});

describe("percentileSize", () => {
  const s = (size: number) => ({ size });

  it("returns null for an empty list", () => {
    expect(percentileSize([], 0.8)).toBeNull();
  });

  it("single value returns that value for any p", () => {
    expect(percentileSize([s(0.1)], 0)).toBeCloseTo(0.1, 6);
    expect(percentileSize([s(0.1)], 0.5)).toBeCloseTo(0.1, 6);
    expect(percentileSize([s(0.1)], 1)).toBeCloseTo(0.1, 6);
  });

  it("p=0.8 on [0.1..0.5] gives 0.42", () => {
    expect(percentileSize([s(0.1), s(0.2), s(0.3), s(0.4), s(0.5)], 0.8)).toBeCloseTo(0.42, 6);
  });

  it("p=0 gives the minimum", () => {
    expect(percentileSize([s(0.1), s(0.2), s(0.3), s(0.4), s(0.5)], 0)).toBeCloseTo(0.1, 6);
  });

  it("p=1 gives the maximum", () => {
    expect(percentileSize([s(0.1), s(0.2), s(0.3), s(0.4), s(0.5)], 1)).toBeCloseTo(0.5, 6);
  });

  it("p above 1 behaves like p=1", () => {
    expect(percentileSize([s(0.1), s(0.2), s(0.3), s(0.4), s(0.5)], 2)).toBeCloseTo(0.5, 6);
  });

  it("ignores 0, NaN and negatives", () => {
    expect(percentileSize([s(0), s(NaN), s(0.2), s(0.4)], 0.5)).toBeCloseTo(0.3, 6);
  });

  it("side-on comic: median under-measures, percentile recovers the true size", () => {
    const sizes = [0.05, 0.06, 0.07, 0.08, 0.09, 0.1, 0.11, 0.12, 0.13, 0.14].map(s);
    expect(medianSize(sizes)).toBeCloseTo(0.095, 6);
    expect(percentileSize(sizes, SIZE_PERCENTILE)).toBeCloseTo(0.122, 3);
  });
});

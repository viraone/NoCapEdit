import { describe, it, expect } from "vitest";
import {
  placeShot,
  pickFps,
  totalFrames,
  framesForShot,
} from "@/lib/multiclip/tapeFrames";
import type { Shot } from "@/lib/multiclip/shotRules";

function shot(start: number, end: number): Shot {
  return { start, end, clipId: "c", job: {} as never, crop: null };
}

describe("placeShot", () => {
  it("maps 1920x1080 no crop into 1920x1080 exactly", () => {
    const p = placeShot(1920, 1080, null, 1920, 1080);
    expect(p.sx).toBe(0);
    expect(p.sy).toBe(0);
    expect(p.sw).toBe(1920);
    expect(p.sh).toBe(1080);
    expect(p.dx).toBe(0);
    expect(p.dy).toBe(0);
    expect(p.dw).toBe(1920);
    expect(p.dh).toBe(1080);
  });

  it("scales 3840x2160 no crop into 1920x1080", () => {
    const p = placeShot(3840, 2160, null, 1920, 1080);
    expect(p.sw).toBe(3840);
    expect(p.sh).toBe(2160);
    expect(p.dw).toBe(1920);
    expect(p.dh).toBe(1080);
    expect(p.dx).toBe(0);
    expect(p.dy).toBe(0);
  });

  it("letterboxes a vertical 1080x1920 into 1920x1080", () => {
    const p = placeShot(1080, 1920, null, 1920, 1080);
    expect(p.dw).toBe(608);
    expect(p.dh).toBe(1080);
    expect(p.dx).toBe(656);
    expect(p.dy).toBe(0);
  });

  it("applies a crop rectangle", () => {
    const p = placeShot(3840, 2160, { x: 0.25, y: 0.19, w: 0.5, h: 0.5 }, 1920, 1080);
    expect(p.sx).toBe(960);
    expect(p.sy).toBeCloseTo(410.4);
    expect(p.sw).toBe(1920);
    expect(p.sh).toBe(1080);
    expect(p.dw).toBe(1920);
    expect(p.dh).toBe(1080);
  });
});

describe("pickFps", () => {
  it("maps rates to the nearest tape standard", () => {
    expect(pickFps(29.97)).toBe(30);
    expect(pickFps(30)).toBe(30);
    expect(pickFps(25)).toBe(25);
    expect(pickFps(24.5)).toBe(25);
    expect(pickFps(23.976)).toBe(24);
    expect(pickFps(60)).toBe(30);
    expect(pickFps(0)).toBe(24);
    expect(pickFps(NaN)).toBe(24);
  });
});

describe("totalFrames", () => {
  it("counts frames over a span", () => {
    expect(totalFrames(0, 100, 24)).toBe(2400);
    expect(totalFrames(0, 10.5, 24)).toBe(252);
    expect(totalFrames(10, 20, 30)).toBe(300);
  });

  it("returns 0 for empty or reversed spans", () => {
    expect(totalFrames(5, 5, 24)).toBe(0);
    expect(totalFrames(10, 5, 24)).toBe(0);
  });
});

describe("framesForShot", () => {
  it("maps a 0-30 shot at 24 fps", () => {
    const r = framesForShot(shot(0, 30), 0, 24, 0);
    expect(r.first).toBe(0);
    expect(r.count).toBe(720);
    expect(r.sourceTimes[0]).toBe(0);
    expect(r.sourceTimes[1]).toBeCloseTo(1 / 24);
  });

  it("maps a 30-37 shot at 24 fps", () => {
    const r = framesForShot(shot(30, 37), 0, 24, 0);
    expect(r.first).toBe(720);
    expect(r.count).toBe(168);
    expect(r.sourceTimes[0]).toBe(30);
  });

  it("applies the offset", () => {
    const r = framesForShot(shot(30, 31), 0, 24, 25.49);
    expect(r.sourceTimes[0]).toBeCloseTo(4.51);
  });

  it("clamps source times to at least 0", () => {
    const r = framesForShot(shot(30, 35), 0, 24, 40);
    for (const t of r.sourceTimes) {
      expect(t).toBe(0);
    }
  });

  it("clamps source times to at most maxSource", () => {
    const r = framesForShot(shot(0, 30), 0, 24, 0, 4);
    for (const t of r.sourceTimes) {
      expect(t).toBeLessThanOrEqual(4);
    }
  });
});

describe("framesForShot contiguity", () => {
  it("contiguous shots at 30 fps add up to totalFrames", () => {
    const shots = [shot(0, 30), shot(30, 37), shot(37, 67), shot(67, 100)];
    const fps = 30;
    let sum = 0;
    let prevFirst = 0;
    let prevCount = 0;
    for (const s of shots) {
      const r = framesForShot(s, 0, fps, 0);
      expect(r.first).toBe(prevFirst + prevCount);
      sum += r.count;
      prevFirst = r.first;
      prevCount = r.count;
    }
    expect(sum).toBe(totalFrames(0, 100, 30));
    expect(totalFrames(0, 100, 30)).toBe(3000);
  });

  it("contiguous shots at 24 fps with fractional boundaries add up", () => {
    const shots = [shot(0, 10.3), shot(10.3, 20.7), shot(20.7, 30)];
    const fps = 24;
    let sum = 0;
    let prevFirst = 0;
    let prevCount = 0;
    for (const s of shots) {
      const r = framesForShot(s, 0, fps, 0);
      expect(r.first).toBe(prevFirst + prevCount);
      sum += r.count;
      prevFirst = r.first;
      prevCount = r.count;
    }
    expect(sum).toBe(totalFrames(0, 30, 24));
    expect(totalFrames(0, 30, 24)).toBe(720);
  });
});

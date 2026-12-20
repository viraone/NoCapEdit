import { describe, expect, it } from "vitest";
import {
  parseClock,
  fmtClock,
  pieceOf,
  pieceNumber,
  videoLength,
  pieceLength,
} from "@/lib/chat/areas/shared";
import { createProject, createClip } from "@/lib/models/project";

const makeClip = (id: string, duration: number, extra = {}) => ({
  ...createClip({ assetId: "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  ...extra,
});

const makeProject = (clips: ReturnType<typeof makeClip>[]) => {
  const p = createProject({ name: "t" });
  p.clips = clips;
  return p;
};

describe("parseClock", () => {
  it("accepts finite numbers >= 0", () => {
    expect(parseClock(0)).toBe(0);
    expect(parseClock(5.6)).toBe(5.6);
    expect(parseClock(62)).toBe(62);
  });

  it("parses clock strings", () => {
    expect(parseClock("0:05.6")).toBe(5.6);
    expect(parseClock("1:02")).toBe(62);
    expect(parseClock("1:02:03")).toBe(3723);
    expect(parseClock("12.5")).toBe(12.5);
  });

  it("allows surrounding spaces", () => {
    expect(parseClock("  1:02  ")).toBe(62);
  });

  it("rejects invalid values", () => {
    expect(parseClock(-1)).toBeNull();
    expect(parseClock(NaN)).toBeNull();
    expect(parseClock("abc")).toBeNull();
    expect(parseClock("")).toBeNull();
    expect(parseClock(null)).toBeNull();
    expect(parseClock({})).toBeNull();
  });
});

describe("fmtClock", () => {
  it("formats seconds", () => {
    expect(fmtClock(5.6)).toBe("0:05.6");
    expect(fmtClock(62)).toBe("1:02.0");
    expect(fmtClock(0)).toBe("0:00.0");
    expect(fmtClock(125.04)).toBe("2:05.0");
  });

  it("rounds to one decimal first", () => {
    expect(fmtClock(59.96)).toBe("1:00.0");
  });
});

describe("pieceOf", () => {
  const project = makeProject([makeClip("A", 4), makeClip("B", 3)]);

  it("returns clip for valid integer index", () => {
    expect(pieceOf(project, 1)).toBe(project.clips[0]);
    expect(pieceOf(project, 2)).toBe(project.clips[1]);
  });

  it("accepts numeric string", () => {
    expect(pieceOf(project, "2")).toBe(project.clips[1]);
  });

  it("returns null for invalid inputs", () => {
    expect(pieceOf(project, 0)).toBeNull();
    expect(pieceOf(project, 1.5)).toBeNull();
    expect(pieceOf(project, 3)).toBeNull();
  });
});

describe("pieceNumber", () => {
  const project = makeProject([makeClip("A", 4), makeClip("B", 3)]);

  it("returns 1-based position", () => {
    expect(pieceNumber(project, "A")).toBe(1);
    expect(pieceNumber(project, "B")).toBe(2);
  });

  it("returns 0 when not found", () => {
    expect(pieceNumber(project, "C")).toBe(0);
  });
});

describe("videoLength", () => {
  it("returns 0 for no clips", () => {
    const project = makeProject([]);
    expect(videoLength(project)).toBe(0);
  });

  it("returns total duration for two clips without fades", () => {
    const project = makeProject([makeClip("A", 4), makeClip("B", 3)]);
    expect(videoLength(project)).toBe(7);
  });
});

describe("pieceLength", () => {
  it("computes length with speed", () => {
    const clip = makeClip("A", 4, { inPoint: 0, outPoint: 4, speed: 2 });
    expect(pieceLength(clip)).toBe(2);
  });

  it("defaults speed to 1", () => {
    const clip = makeClip("A", 4, { inPoint: 0, outPoint: 4, speed: 0 });
    expect(pieceLength(clip)).toBe(4);
  });
});

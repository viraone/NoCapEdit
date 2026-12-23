import { describe, expect, it } from "vitest";
import {
  boxFromFractions,
  readFps,
  grayArgs,
  fillArgs,
  pgmFile,
  timeFromLog,
} from "@/lib/watermark/markSteps";
import type { MarkRegion } from "@/lib/watermark/findMark";

describe("boxFromFractions", () => {
  it("rounds fractions to whole pixels", () => {
    const box = boxFromFractions(
      { x: 0.4, y: 0.9, w: 0.25, h: 0.08 },
      1280,
      720
    );
    expect(box).toEqual({ x: 512, y: 648, w: 320, h: 58 });
  });
});

describe("readFps", () => {
  it("keeps sampleFps when budget is not reached", () => {
    const region: MarkRegion = {
      x: 0,
      y: 0,
      w: 366,
      h: 70,
      inner: { x0: 8, y0: 8, x1: 358, y1: 62 },
    };
    expect(readFps(115, region)).toBe(2.09);
  });

  it("lowers fps to stay within the budget", () => {
    const region: MarkRegion = {
      x: 0,
      y: 0,
      w: 1920,
      h: 400,
      inner: { x0: 0, y0: 0, x1: 1920, y1: 400 },
    };
    expect(readFps(600, region)).toBe(0.086);
  });
});

describe("grayArgs", () => {
  it("builds the raw grey frame command", () => {
    const region: MarkRegion = {
      x: 492,
      y: 644,
      w: 366,
      h: 70,
      inner: { x0: 8, y0: 8, x1: 358, y1: 62 },
    };
    expect(grayArgs("in/src.mp4", region, 2.09, "gray.raw")).toEqual([
      "-i",
      "in/src.mp4",
      "-vf",
      "fps=2.09,format=gray,crop=366:70:492:644",
      "-an",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "gray",
      "gray.raw",
    ]);
  });
});

describe("fillArgs", () => {
  it("builds the copy-audio fill command", () => {
    expect(fillArgs("in/src.mp4", "mask.pgm", "out.mp4", "copy")).toEqual([
      "-i",
      "in/src.mp4",
      "-vf",
      "removelogo=mask.pgm",
      "-c:v",
      "libx264",
      "-crf",
      "16",
      "-preset",
      "veryfast",
      "-g",
      "60",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "copy",
      "-movflags",
      "+faststart",
      "out.mp4",
    ]);
  });

  it("builds the aac fill command", () => {
    expect(fillArgs("in/src.mp4", "mask.pgm", "out.mp4", "aac")).toEqual([
      "-i",
      "in/src.mp4",
      "-vf",
      "removelogo=mask.pgm",
      "-c:v",
      "libx264",
      "-crf",
      "16",
      "-preset",
      "veryfast",
      "-g",
      "60",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-movflags",
      "+faststart",
      "out.mp4",
    ]);
  });
});

describe("pgmFile", () => {
  it("writes a P5 header followed by the grey bytes", () => {
    const file = pgmFile(new Uint8Array([0, 255, 7, 9]), 2, 2);
    expect(file.length).toBe(15);
    expect(file[0]).toBe(80);
    expect(file[1]).toBe(53);
    expect(file[2]).toBe(10);
    expect(Array.from(file.subarray(11))).toEqual([0, 255, 7, 9]);
  });
});

describe("timeFromLog", () => {
  it("parses a time field into seconds", () => {
    const line =
      "frame=  100 fps= 30 q=28.0 size=  256kB time=00:01:02.50 bitrate= 33.5kbits/s";
    expect(timeFromLog(line)).toBeCloseTo(62.5);
  });

  it("returns null for N/A or missing time", () => {
    expect(timeFromLog("time=N/A")).toBeNull();
    expect(timeFromLog("frame=  100 fps= 30")).toBeNull();
  });
});

import { sampleFps, type MarkBox, type MarkRegion } from "@/lib/watermark/findMark";

/** Bytes of grey frames the job will read at most. */
export const READ_BUDGET = 40_000_000;

/** A box given as fractions (0..1) of the picture, turned into whole pixels of the frame. */
export function boxFromFractions(
  frac: { x: number; y: number; w: number; h: number },
  frameW: number,
  frameH: number
): MarkBox {
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return {
    x: Math.round(clamp(frac.x) * frameW),
    y: Math.round(clamp(frac.y) * frameH),
    w: Math.round(clamp(frac.w) * frameW),
    h: Math.round(clamp(frac.h) * frameH),
  };
}

/** Frames per second to read for the region: sampleFps(duration), lowered so fps * duration * region.w * region.h stays within READ_BUDGET. */
export function readFps(duration: number, region: MarkRegion): number {
  const start = sampleFps(duration);
  let limit = start;
  if (duration > 0 && Number.isFinite(duration)) {
    limit = READ_BUDGET / (duration * region.w * region.h);
  }
  const result = Math.min(start, limit);
  const rounded = Math.floor(result * 1000) / 1000;
  return Math.max(0.01, rounded);
}

/** ffmpeg command that writes the region of the video as raw grey frames. */
export function grayArgs(
  input: string,
  region: MarkRegion,
  fps: number,
  output: string
): string[] {
  return [
    "-i",
    input,
    "-vf",
    // Grey first: a crop of the colour picture is rounded to even numbers, which shifts every row read after it.
    `fps=${fps},format=gray,crop=${region.w}:${region.h}:${region.x}:${region.y}`,
    "-an",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "gray",
    output,
  ];
}

/** ffmpeg command that fills the masked pixels on every frame and writes an MP4. */
export function fillArgs(
  input: string,
  maskName: string,
  output: string,
  audio: "copy" | "aac"
): string[] {
  const args = [
    "-i",
    input,
    "-vf",
    `removelogo=${maskName}`,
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
  ];
  if (audio === "aac") {
    args.push("-c:a", "aac", "-b:a", "192k");
  } else {
    args.push("-c:a", "copy");
  }
  args.push("-movflags", "+faststart", output);
  return args;
}

/** A binary PGM picture file (P5) of a grey image. */
export function pgmFile(gray: Uint8Array, w: number, h: number): Uint8Array {
  const header = `P5\n${w} ${h}\n255\n`;
  const headerBytes = new TextEncoder().encode(header);
  const out = new Uint8Array(headerBytes.length + w * h);
  out.set(headerBytes, 0);
  out.set(gray.subarray(0, w * h), headerBytes.length);
  return out;
}

/** Seconds from an ffmpeg progress line like "frame= 100 fps=30 ... time=00:01:02.50 bitrate=...", or null. */
export function timeFromLog(line: string): number | null {
  const match = line.match(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!match) {
    return null;
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  return hours * 3600 + minutes * 60 + seconds;
}

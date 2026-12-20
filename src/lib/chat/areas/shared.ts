import type { Clip, VideoProject } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";

export type AreaResult<T> = { change: T } | { refused: string } | null;

export const NOT_POSSIBLE = "It suggested something that is not possible here yet.";

export function parseClock(v: unknown): number | null {
  if (typeof v === "number") {
    if (Number.isFinite(v) && v >= 0) {
      return v;
    }
    return null;
  }
  if (typeof v === "string") {
    const trimmed = v.trim();
    if (trimmed === "") {
      return null;
    }
    const parts = trimmed.split(":");
    if (parts.length > 3) {
      return null;
    }
    let total = 0;
    for (const part of parts) {
      if (part === "") {
        return null;
      }
      const n = Number(part);
      if (!Number.isFinite(n) || n < 0) {
        return null;
      }
      total = total * 60 + n;
    }
    return total;
  }
  return null;
}

export function fmtClock(sec: number): string {
  const rounded = Math.round(sec * 10) / 10;
  const totalTenths = Math.round(rounded * 10);
  const minutes = Math.floor(totalTenths / 600);
  const secondsTenths = totalTenths % 600;
  const wholeSeconds = Math.floor(secondsTenths / 10);
  const tenths = secondsTenths % 10;
  const secStr = String(wholeSeconds).padStart(2, "0");
  return `${minutes}:${secStr}.${tenths}`;
}

export function pieceOf(project: VideoProject, v: unknown): Clip | null {
  let n: number | null = null;
  if (typeof v === "number") {
    n = v;
  } else if (typeof v === "string") {
    const parsed = Number(v);
    if (Number.isFinite(parsed)) {
      n = parsed;
    }
  }
  if (n === null) {
    return null;
  }
  if (!Number.isInteger(n)) {
    return null;
  }
  if (n < 1 || n > project.clips.length) {
    return null;
  }
  return project.clips[n - 1];
}

export function pieceNumber(project: VideoProject, clipId: string): number {
  const index = project.clips.findIndex((c) => c.id === clipId);
  if (index === -1) {
    return 0;
  }
  return index + 1;
}

export function videoLength(project: VideoProject): number {
  const layouts = layoutClips(project.clips);
  if (layouts.length === 0) {
    return 0;
  }
  return layouts[layouts.length - 1].end;
}

export function pieceLength(clip: Clip): number {
  return (clip.outPoint - clip.inPoint) / (clip.speed || 1);
}

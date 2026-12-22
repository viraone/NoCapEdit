import type { VideoProject, Clip, CaptionCue, Overlay } from "@/lib/models/project";
import { layoutClips, projectDuration } from "@/lib/models/timeline";

export interface DoneInfo {
  before: number;
  after: number;
  spot: number | null;
}

const EPS = 0.001;

function clipDiffers(a: Clip, b: Clip): boolean {
  return (
    a.assetId !== b.assetId ||
    Math.abs(a.inPoint - b.inPoint) >= EPS ||
    Math.abs(a.outPoint - b.outPoint) >= EPS ||
    Math.abs(a.speed - b.speed) >= EPS ||
    Math.abs(a.zoom - b.zoom) >= EPS ||
    Math.abs(a.pan.x - b.pan.x) >= EPS ||
    Math.abs(a.pan.y - b.pan.y) >= EPS ||
    Math.abs(a.volume - b.volume) >= EPS ||
    a.background !== b.background
  );
}

function clipCandidates(before: Clip[], after: Clip[]): number[] {
  const beforeLayouts = layoutClips(before);
  const afterLayouts = layoutClips(after);
  const n = Math.min(beforeLayouts.length, afterLayouts.length);
  for (let i = 0; i < n; i++) {
    const a = beforeLayouts[i].clip;
    const b = afterLayouts[i].clip;
    if (!clipDiffers(a, b)) continue;
    const start = beforeLayouts[i].start;
    const onlyOutPoint =
      a.assetId === b.assetId &&
      Math.abs(a.inPoint - b.inPoint) < EPS &&
      Math.abs(a.speed - b.speed) < EPS &&
      !clipDiffers(a, { ...b, outPoint: a.outPoint });
    if (onlyOutPoint) {
      const minOut = Math.min(a.outPoint, b.outPoint);
      return [start + (minOut - a.inPoint) / a.speed];
    }
    return [start];
  }
  if (beforeLayouts.length !== afterLayouts.length) {
    const shorter = beforeLayouts.length < afterLayouts.length ? beforeLayouts : afterLayouts;
    if (shorter.length === 0) return [0];
    return [shorter[shorter.length - 1].end];
  }
  return [];
}

function captionCandidates(before: CaptionCue[], after: CaptionCue[]): number[] {
  const beforeMap = new Map(before.map((c) => [c.id, c]));
  const afterMap = new Map(after.map((c) => [c.id, c]));
  const candidates: number[] = [];
  for (const [id, newCue] of afterMap) {
    const oldCue = beforeMap.get(id);
    if (!oldCue) {
      candidates.push(newCue.start);
      continue;
    }
    const textChanged = oldCue.text !== newCue.text;
    const startChanged = Math.abs(oldCue.start - newCue.start) >= EPS;
    const endChanged = Math.abs(oldCue.end - newCue.end) >= EPS;
    if (textChanged || startChanged || endChanged) {
      candidates.push(newCue.start);
    }
  }
  for (const [id, oldCue] of beforeMap) {
    if (!afterMap.has(id)) {
      candidates.push(oldCue.start);
    }
  }
  return candidates;
}

function overlayCandidates(before: Overlay[], after: Overlay[]): number[] {
  const beforeMap = new Map(before.map((o) => [o.id, o]));
  const afterMap = new Map(after.map((o) => [o.id, o]));
  const candidates: number[] = [];
  for (const [id, newOverlay] of afterMap) {
    const oldOverlay = beforeMap.get(id);
    if (!oldOverlay) {
      candidates.push((newOverlay as unknown as { start: number }).start);
      continue;
    }
    if (JSON.stringify(oldOverlay) !== JSON.stringify(newOverlay)) {
      candidates.push((newOverlay as unknown as { start: number }).start);
    }
  }
  for (const [id, oldOverlay] of beforeMap) {
    if (!afterMap.has(id)) {
      candidates.push((oldOverlay as unknown as { start: number }).start);
    }
  }
  return candidates;
}

export function doneInfo(before: VideoProject, after: VideoProject): DoneInfo {
  const beforeDur = projectDuration(before.clips, before.uppers);
  const afterDur = projectDuration(after.clips, after.uppers);
  const candidates = [
    ...clipCandidates(before.clips, after.clips),
    ...captionCandidates(before.cues, after.cues),
    ...overlayCandidates(before.overlays, after.overlays),
  ];
  let spot: number | null = null;
  if (candidates.length > 0) {
    spot = Math.min(...candidates);
    spot = Math.round(spot * 1000) / 1000;
  }
  return { before: beforeDur, after: afterDur, spot };
}

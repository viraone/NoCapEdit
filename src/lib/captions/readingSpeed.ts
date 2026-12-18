import type { CaptionCue } from "@/lib/models/project";
import { mergeCues, splitCue, sortCues } from "@/lib/speech/captionBuilder";

export const MAX_CPS = 20;
export const MIN_SECONDS = 0.7;
export const MAX_CHARS = 42;

type Field = "text" | "translatedText";
export type CaptionProblem = "fast" | "long";
export type CaptionFix = "hold" | "joinNext" | "joinPrevious" | "split";

export function shownLength(cue: CaptionCue, field: Field): number {
  const value = cue[field] ?? cue.text;
  return value.trim().length;
}

export function captionProblem(cue: CaptionCue, field: Field): CaptionProblem | null {
  const length = shownLength(cue, field);
  if (length === 0) {
    return null;
  }
  if (length > MAX_CHARS + 0.001) {
    return "long";
  }
  const duration = cue.end - cue.start;
  if (duration < MIN_SECONDS - 0.001) {
    return "fast";
  }
  if (duration > 0 && length / duration > MAX_CPS + 0.001) {
    return "fast";
  }
  return null;
}

export function neededEnd(cue: CaptionCue, field: Field): number {
  const length = shownLength(cue, field);
  return cue.start + Math.max(MIN_SECONDS, length / MAX_CPS);
}

export function suggestFix(
  cues: CaptionCue[],
  id: string,
  field: Field,
  duration: number
): CaptionFix | null {
  const sorted = sortCues(cues);
  const index = sorted.findIndex((cue) => cue.id === id);
  if (index === -1) {
    return null;
  }
  const cue = sorted[index];
  const problem = captionProblem(cue, field);
  if (!problem) {
    return null;
  }
  if (problem === "long") {
    if (cue.translatedText) {
      return null;
    }
    const words = (cue[field] ?? cue.text).trim().split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      return "split";
    }
    return null;
  }

  const next = sorted[index + 1];
  const prev = sorted[index - 1];
  const limit = next ? next.start : duration;

  if (neededEnd(cue, field) <= limit + 0.001) {
    return "hold";
  }

  if (
    next &&
    next.start - cue.end <= 0.5 &&
    cue.speaker === next.speaker &&
    !cue.anchor &&
    !next.anchor
  ) {
    const merged = mergeCues(cue, next);
    if (!captionProblem(merged, field)) {
      return "joinNext";
    }
  }

  if (
    prev &&
    cue.start - prev.end <= 0.5 &&
    prev.speaker === cue.speaker &&
    !prev.anchor &&
    !cue.anchor
  ) {
    const merged = mergeCues(prev, cue);
    if (!captionProblem(merged, field)) {
      return "joinPrevious";
    }
  }

  return null;
}

export function applyFix(
  cues: CaptionCue[],
  id: string,
  field: Field,
  duration: number
): CaptionCue[] {
  const fix = suggestFix(cues, id, field, duration);
  if (!fix) {
    return cues;
  }

  const sorted = sortCues(cues);
  const index = sorted.findIndex((cue) => cue.id === id);
  if (index === -1) {
    return cues;
  }
  const cue = sorted[index];

  if (fix === "hold") {
    const updated = { ...cue, end: neededEnd(cue, field) };
    return sorted.map((c) => (c.id === id ? updated : c));
  }

  if (fix === "joinNext") {
    const next = sorted[index + 1];
    const merged = mergeCues(cue, next);
    const speaker = cue.speaker ?? next.speaker;
    const withId = { ...merged, id, speaker };
    const result = sorted.filter((c) => c.id !== id && c.id !== next.id);
    result.push(withId);
    return sortCues(result);
  }

  if (fix === "joinPrevious") {
    const prev = sorted[index - 1];
    const merged = mergeCues(prev, cue);
    const speaker = prev.speaker ?? cue.speaker;
    const withId = { ...merged, id, speaker };
    const result = sorted.filter((c) => c.id !== id && c.id !== prev.id);
    result.push(withId);
    return sortCues(result);
  }

  if (fix === "split") {
    const words = (cue[field] ?? cue.text).trim().split(/\s+/).filter(Boolean);
    const splitIndex = Math.ceil(words.length / 2);
    const parts = splitCue(cue, splitIndex);
    if (!parts) {
      return cues;
    }
    const [first, second] = parts;
    const firstWithId = { ...first, id };
    const result = sorted.filter((c) => c.id !== id);
    result.push(firstWithId, second);
    return sortCues(result);
  }

  return cues;
}

export function problemIds(cues: CaptionCue[], field: Field): string[] {
  const sorted = sortCues(cues);
  return sorted
    .filter((cue) => captionProblem(cue, field) !== null)
    .map((cue) => cue.id);
}

export function fixAll(
  cues: CaptionCue[],
  field: Field,
  duration: number
): CaptionCue[] {
  const ids = problemIds(cues, field);
  let current = cues;
  for (const id of ids) {
    const exists = current.some((cue) => cue.id === id);
    if (!exists) {
      continue;
    }
    if (captionProblem(current.find((cue) => cue.id === id)!, field) === null) {
      continue;
    }
    current = applyFix(current, id, field, duration);
  }
  return current;
}

import type { VideoProject } from "@/lib/models/project";

export interface SpeechSpan {
  start: number;
  end: number;
}

export const DUCK_LEVEL = 0.25;
export const DUCK_RAMP = 0.3;
export const DUCK_JOIN_GAP = 0.8;

const MAX_FILTER_TERMS = 40;
const EPS = 1e-12;

const SOUND_TAG_RE = /\[[^\]]*\]|\([^)]*\)|\{[^}]*\}|<[^>]*>|\*[^*]*\*/g;
const MUSIC_NOTE_RE = /[♩-♯\u{1F3B5}\u{1F3B6}\u{1F3BC}️]/gu;
const PUNCTUATION_RE = /[\s.,!?;:…~\-–—'"“”‘’()\[\]{}*]+/g;

function isSoundOnly(text: string | undefined): boolean {
  if (!text) return true;
  let rest = text;
  for (;;) {
    const next = rest.replace(SOUND_TAG_RE, " ");
    if (next === rest) break;
    rest = next;
  }
  rest = rest.replace(MUSIC_NOTE_RE, " ").replace(PUNCTUATION_RE, "");
  return rest.length === 0;
}

export function speechSpans(project: Pick<VideoProject, "cues" | "voiceovers">): SpeechSpan[] {
  const spans: SpeechSpan[] = [];

  for (const cue of project.cues ?? []) {
    const words = cue.words ?? [];
    if (words.length > 0) {
      if (cue.text && isSoundOnly(cue.text)) continue;
      for (const word of words) {
        if (!isSoundOnly(word.text)) spans.push({ start: word.start, end: word.end });
      }
    } else if (!isSoundOnly(cue.text)) {
      spans.push({ start: cue.start, end: cue.end });
    }
  }

  for (const vo of project.voiceovers ?? []) {
    if (vo.kind === "sfx") continue;
    spans.push({ start: vo.start, end: vo.start + vo.duration });
  }

  const valid = spans.filter((span) => span.end > span.start).sort((a, b) => a.start - b.start);
  const merged: SpeechSpan[] = [];
  for (const span of valid) {
    const current = merged[merged.length - 1];
    if (current && span.start - current.end < DUCK_JOIN_GAP - EPS) {
      current.end = Math.max(current.end, span.end);
    } else {
      merged.push({ start: span.start, end: span.end });
    }
  }
  return merged;
}

function clamp01(n: number): number {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

export function duckGain(spans: SpeechSpan[], t: number): number {
  let duck = 0;
  for (const span of spans) {
    let amount: number;
    if (t < span.start) {
      amount = (t - (span.start - DUCK_RAMP)) / DUCK_RAMP;
    } else if (t > span.end) {
      amount = (span.end + DUCK_RAMP - t) / DUCK_RAMP;
    } else {
      amount = 1;
    }
    duck += clamp01(amount);
  }
  return 1 - (1 - DUCK_LEVEL) * clamp01(duck);
}

function round3(n: number): number {
  const r = Math.round(n * 1000) / 1000;
  return r === 0 ? 0 : r;
}

function shiftTerm(a: number): string {
  return a < 0 ? `+${String(-a)}` : `-${String(a)}`;
}

export function duckFilters(spans: SpeechSpan[], segmentStart: number, segmentDuration: number): string[] {
  if (!(segmentDuration > 0)) return [];
  const segmentEnd = segmentStart + segmentDuration;
  const active = spans.filter(
    (span) =>
      span.end + DUCK_RAMP - segmentStart > EPS &&
      segmentEnd - (span.start - DUCK_RAMP) > EPS,
  );

  const filters: string[] = [];
  for (let i = 0; i < active.length; i += MAX_FILTER_TERMS) {
    const terms = active.slice(i, i + MAX_FILTER_TERMS).map((span) => {
      const a = round3(span.start - DUCK_RAMP - segmentStart);
      const b = round3(span.end + DUCK_RAMP - segmentStart);
      return `clip(min((t${shiftTerm(a)})/${DUCK_RAMP},(${String(b)}-t)/${DUCK_RAMP}),0,1)`;
    });
    filters.push(`volume=volume='1-${String(1 - DUCK_LEVEL)}*clip(${terms.join("+")},0,1)':eval=frame`);
  }
  return filters;
}

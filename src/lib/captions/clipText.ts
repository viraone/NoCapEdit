import type { CaptionCue, WordTiming } from "@/lib/models/project";

function normalizeToken(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

export function cutCueToWindow(
  cue: CaptionCue,
  offset: number,
  from: number,
  to: number,
): { text: string; words: WordTiming[] | undefined } | null {
  if (!cue.words) {
    return { text: cue.text, words: undefined };
  }
  if (cue.words.length === 0) {
    return { text: cue.text, words: [] };
  }

  const kept: WordTiming[] = [];
  const keptIndices: number[] = [];
  for (let i = 0; i < cue.words.length; i++) {
    const w = cue.words[i];
    const shiftedStart = w.start - offset;
    if (w.end <= w.start) {
      if (shiftedStart >= from && shiftedStart <= to) {
        kept.push({ text: w.text, start: shiftedStart, end: shiftedStart });
        keptIndices.push(i);
      }
    } else {
      const start = Math.min(Math.max(shiftedStart, from), to);
      const end = Math.min(Math.max(w.end - offset, from), to);
      if (end > start) {
        kept.push({ text: w.text, start, end });
        keptIndices.push(i);
      }
    }
  }

  const stale = !cue.words.some((w) => w.end > cue.start && w.start < cue.end);
  if (stale) {
    return { text: cue.text, words: kept };
  }

  if (kept.length === 0) {
    return null;
  }

  if (kept.length === cue.words.length) {
    return { text: cue.text, words: kept };
  }

  const tokens: { text: string; start: number; end: number }[] = [];
  for (const m of cue.text.matchAll(/\S+/g)) {
    tokens.push({ text: m[0], start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  }

  if (tokens.length === cue.words.length) {
    const first = keptIndices[0];
    const last = keptIndices[keptIndices.length - 1];
    const consecutive = keptIndices.every((idx, k) => idx === first + k);
    if (consecutive) {
      const sub = cue.text.slice(tokens[first].start, tokens[last].end);
      return { text: sub, words: kept };
    }
    const joined = keptIndices.map((idx) => tokens[idx].text).join(" ");
    return { text: joined, words: kept };
  }

  const firstKept = keptIndices[0];
  const lastKept = keptIndices[keptIndices.length - 1];
  const headDropped = cue.words.slice(0, firstKept);
  const tailDropped = cue.words.slice(lastKept + 1);

  let headOk = false;
  if (headDropped.length > 0 && headDropped.length <= tokens.length) {
    headOk = headDropped.every((w, i) => normalizeToken(w.text) === normalizeToken(tokens[i].text));
  } else if (headDropped.length === 0) {
    headOk = true;
  }

  let tailOk = false;
  if (tailDropped.length > 0 && tailDropped.length <= tokens.length) {
    const offsetT = tokens.length - tailDropped.length;
    tailOk = tailDropped.every((w, i) => normalizeToken(w.text) === normalizeToken(tokens[offsetT + i].text));
  } else if (tailDropped.length === 0) {
    tailOk = true;
  }

  const headRemove = headDropped.length > 0 && headOk ? headDropped.length : 0;
  const tailRemove = tailDropped.length > 0 && tailOk ? tailDropped.length : 0;

  if (headRemove === 0 && tailRemove === 0) {
    return { text: cue.text, words: kept };
  }

  const remaining = tokens.slice(headRemove, tokens.length - tailRemove);
  if (remaining.length === 0) {
    return { text: cue.text, words: kept };
  }

  const sub = cue.text.slice(remaining[0].start, remaining[remaining.length - 1].end);
  return { text: sub, words: kept };
}

import type { CaptionCue, VideoProject } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";

export interface OutsideFix {
  id: string;
  before: string;
  after: string | null;
}

function norm(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

function sameText(a: string, b: string): boolean {
  const na = norm(a);
  const nb = norm(b);
  return na.length > 0 && na === nb;
}

function hasLetterOrDigit(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(text);
}

interface Token {
  text: string;
  start: number;
  end: number;
}

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  for (const m of text.matchAll(/\S+/g)) {
    tokens.push({ text: m[0], start: m.index!, end: m.index! + m[0].length });
  }
  return tokens;
}

function findFix(cue: CaptionCue, atStart: boolean, atEnd: boolean): OutsideFix | null {
  if (cue.words === undefined) return null;
  if (!cue.text.trim()) return null;

  if (cue.words.length === 0) {
    if (atStart || atEnd) return { id: cue.id, before: cue.text, after: null };
    return null;
  }

  const tokens = tokenize(cue.text);
  if (tokens.length <= cue.words.length) return null;

  const words = cue.words;
  let bestStart = -1;
  let bestEnd = -1;

  for (let i = 0; i + words.length <= tokens.length; i++) {
    let match = true;
    for (let j = 0; j < words.length; j++) {
      if (!sameText(tokens[i + j].text, words[j].text)) {
        match = false;
        break;
      }
    }
    if (!match) continue;

    let valid = true;
    if (i > 0 && !atStart) valid = false;
    if (i + words.length < tokens.length && !atEnd) valid = false;

    if (valid) {
      for (let k = 0; k < i; k++) {
        if (!hasLetterOrDigit(tokens[k].text)) {
          valid = false;
          break;
        }
      }
    }
    if (valid) {
      for (let k = i + words.length; k < tokens.length; k++) {
        if (!hasLetterOrDigit(tokens[k].text)) {
          valid = false;
          break;
        }
      }
    }

    if (valid) {
      bestStart = tokens[i].start;
      bestEnd = tokens[i + words.length - 1].end;
    }
  }

  if (bestStart === -1) return null;
  const after = cue.text.substring(bestStart, bestEnd);
  if (after === cue.text) return null;
  return { id: cue.id, before: cue.text, after };
}

export function findOutsideWords(project: VideoProject): OutsideFix[] {
  const layout = layoutClips(project.clips);
  const starts = layout.map((l) => l.start);
  const ends = layout.map((l) => l.end);

  const fixes: OutsideFix[] = [];
  for (const cue of project.cues) {
    const atStart = starts.some((s) => Math.abs(cue.start - s) <= 0.05);
    const atEnd = ends.some((e) => Math.abs(cue.end - e) <= 0.05);
    const fix = findFix(cue, atStart, atEnd);
    if (fix) fixes.push(fix);
  }
  return fixes;
}

export function removeOutsideWords(project: VideoProject): number {
  const fixes = findOutsideWords(project);
  if (!fixes.length) return 0;

  const fixMap = new Map(fixes.map((f) => [f.id, f]));
  const next: CaptionCue[] = [];
  let changed = 0;

  for (const cue of project.cues) {
    const fix = fixMap.get(cue.id);
    if (!fix) {
      next.push(cue);
      continue;
    }
    changed++;
    if (fix.after === null) continue;
    next.push({ ...cue, text: fix.after, translatedText: undefined });
  }

  project.cues = next;
  return changed;
}

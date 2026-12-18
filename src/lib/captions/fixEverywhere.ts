import type { CaptionCue } from "@/lib/models/project";
import { keyWordAfterEdit } from "./keyWord";

export interface WordFix {
  from: string;
  to: string;
}

export interface FixHit {
  cueId: string;
  start: number;
  text: string;
  fixed: string;
}

type Field = "text" | "translatedText";

function split(token: string): { lead: string; core: string; trail: string } {
  const m = token.match(/^([^\p{L}\p{N}']*)(.*?)([^\p{L}\p{N}']*)$/u);
  if (!m) {
    return { lead: "", core: token, trail: "" };
  }
  return { lead: m[1], core: m[2], trail: m[3] };
}

const STOPWORDS = new Set([
  "the",
  "a",
  "an",
  "and",
  "or",
  "but",
  "so",
  "i",
  "it",
  "we",
  "he",
  "she",
  "they",
  "you",
  "this",
  "that",
  "is",
  "are",
  "was",
  "in",
  "on",
  "of",
  "to",
  "for",
  "at",
  "my",
  "me",
  "be",
  "do",
  "not",
  "no",
  "if",
  "as",
]);

export function wordFixes(before: string, after: string): WordFix[] {
  const a = before.split(/\s+/).filter((t) => t.length > 0);
  const b = after.split(/\s+/).filter((t) => t.length > 0);

  const candidates: WordFix[] = [];

  if (a.length === b.length) {
    for (let i = 0; i < a.length; i++) {
      const ca = split(a[i]).core;
      const cb = split(b[i]).core;
      if (ca !== cb) {
        candidates.push({ from: ca, to: cb });
      }
    }
  } else {
    let prefix = 0;
    while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) {
      prefix++;
    }
    let suffix = 0;
    while (
      suffix < a.length - prefix &&
      suffix < b.length - prefix &&
      a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
    ) {
      suffix++;
    }
    const oldRem = a.slice(prefix, a.length - suffix);
    const newRem = b.slice(prefix, b.length - suffix);
    if (oldRem.length >= 1 && oldRem.length <= 3 && newRem.length >= 1 && newRem.length <= 3) {
      const from = oldRem.map((t) => split(t).core).join(" ");
      const to = newRem.map((t) => split(t).core).join(" ");
      candidates.push({ from, to });
    }
  }

  const result: WordFix[] = [];
  const seen = new Set<string>();

  for (const cand of candidates) {
    const from = cand.from;
    const to = cand.to;
    if (from === to) {
      continue;
    }
    if (from.length === 0 || to.length === 0) {
      continue;
    }
    if (STOPWORDS.has(from.toLowerCase())) {
      continue;
    }
    if (
      from.length <= 3 &&
      from.slice(1) === to.slice(1) &&
      from[0].toLowerCase() === to[0].toLowerCase()
    ) {
      continue;
    }
    const key = from + "\u0000" + to;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push({ from, to });
  }

  return result;
}

export function findFixHits(
  cues: CaptionCue[],
  skipCueId: string,
  fixes: WordFix[],
  field: Field
): FixHit[] {
  const hits: FixHit[] = [];

  for (const cue of cues) {
    if (cue.id === skipCueId) {
      continue;
    }
    const original = cue[field];
    if (typeof original !== "string") {
      continue;
    }

    const tokens = original.split(/\s+/).filter((t) => t.length > 0);
    const originalJoined = tokens.join(" ");

    for (const fix of fixes) {
      const f = fix.from.split(" ");
      const t = fix.to.split(" ");
      let i = 0;
      while (i < tokens.length) {
        let matched = true;
        if (i + f.length > tokens.length) {
          break;
        }
        for (let j = 0; j < f.length; j++) {
          const core = split(tokens[i + j]).core;
          if (core.toLowerCase() !== f[j].toLowerCase()) {
            matched = false;
            break;
          }
        }
        if (matched) {
          const replacement = [...t];
          const firstCore = split(tokens[i]).core;
          if (firstCore.length > 0 && firstCore[0] === firstCore[0].toUpperCase() && firstCore[0] !== firstCore[0].toLowerCase()) {
            replacement[0] = replacement[0].charAt(0).toUpperCase() + replacement[0].slice(1);
          }
          const lead = split(tokens[i]).lead;
          const trail = split(tokens[i + f.length - 1]).trail;
          replacement[0] = lead + replacement[0];
          replacement[replacement.length - 1] = replacement[replacement.length - 1] + trail;
          tokens.splice(i, f.length, ...replacement);
          i += replacement.length;
        } else {
          i++;
        }
      }
    }

    const fixed = tokens.join(" ");
    if (fixed !== originalJoined) {
      hits.push({
        cueId: cue.id,
        start: cue.start,
        text: original,
        fixed,
      });
    }
  }

  hits.sort((x, y) => x.start - y.start);
  return hits;
}

export function applyFixHits(cues: CaptionCue[], hits: FixHit[], field: Field): void {
  const byCue = new Map<string, FixHit>();
  for (const hit of hits) {
    byCue.set(hit.cueId, hit);
  }

  for (const cue of cues) {
    const hit = byCue.get(cue.id);
    if (!hit) {
      continue;
    }
    const oldText = cue[field];
    cue[field] = hit.fixed;
    if (cue.keyWord && typeof oldText === "string") cue.keyWord = keyWordAfterEdit(oldText, hit.fixed, cue.keyWord);
    if (field === "text" && cue.words && typeof oldText === "string") {
      const oldTokens = oldText.split(/\s+/).filter((t) => t.length > 0);
      const newTokens = hit.fixed.split(/\s+/).filter((t) => t.length > 0);
      if (cue.words.length === oldTokens.length && cue.words.length === newTokens.length) {
        for (let i = 0; i < cue.words.length; i++) {
          cue.words[i].text = newTokens[i];
        }
      }
    }
  }
}

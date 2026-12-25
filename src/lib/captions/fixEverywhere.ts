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

export interface TokenEdit {
  at: number;
  count: number;
  put: string[];
}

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

export function findTokenEdits(
  tokens: string[],
  fix: WordFix,
  exact?: boolean
): TokenEdit[] {
  const f = fix.from.split(/\s+/).filter((w) => w.length > 0);
  const t = fix.to.split(/\s+/).filter((w) => w.length > 0);
  if (f.length === 0 || t.length === 0) {
    return [];
  }

  const edits: TokenEdit[] = [];
  let i = 0;
  while (i < tokens.length) {
    const match = tryMatch(tokens, i, f);
    if (match === null) {
      i++;
      continue;
    }
    const n = match.count;
    let count = n;
    if (t.length > f.length) {
      for (let k = t.length - 1; k >= 1; k--) {
        if (i + n + k > tokens.length) {
          continue;
        }
        let same = true;
        for (let j = 0; j < k; j++) {
          const tokCore = split(tokens[i + n + j]).core.toLowerCase();
          const wordCore = split(t[t.length - k + j]).core.toLowerCase();
          if (tokCore !== wordCore) {
            same = false;
            break;
          }
        }
        if (same) {
          count = n + k;
          break;
        }
      }
    }

    const put = [...t];
    if (!exact) {
      const firstCore = split(tokens[i]).core;
      if (
        firstCore.length > 0 &&
        firstCore[0] === firstCore[0].toUpperCase() &&
        firstCore[0] !== firstCore[0].toLowerCase()
      ) {
        put[0] = put[0].charAt(0).toUpperCase() + put[0].slice(1);
      }
    }
    const lead = split(tokens[i]).lead;
    const trail = split(tokens[i + count - 1]).trail;
    put[0] = lead + put[0];
    put[put.length - 1] = put[put.length - 1] + trail;

    const consumed = tokens.slice(i, i + count);
    const isSame =
      consumed.length === put.length &&
      consumed.every((tok, idx) => tok === put[idx]);
    if (!isSame) {
      edits.push({ at: i, count, put });
    }
    i += count;
  }

  return edits;
}

function tryMatch(
  tokens: string[],
  start: number,
  f: string[]
): { count: number } | null {
  let pos = start;
  for (let j = 0; j < f.length; j++) {
    const fromWord = f[j];
    const fromCore = split(fromWord).core.toLowerCase();
    if (pos >= tokens.length) {
      return null;
    }
    const tokCore = split(tokens[pos]).core.toLowerCase();
    if (tokCore === fromCore) {
      pos++;
      continue;
    }
    if (/^\d+\.\d+$/.test(fromWord)) {
      const dot = fromWord.indexOf(".");
      const before = fromWord.slice(0, dot);
      const after = fromWord.slice(dot + 1);
      if (pos + 1 < tokens.length) {
        const first = split(tokens[pos]);
        const second = split(tokens[pos + 1]);
        if (
          first.core.toLowerCase() === before.toLowerCase() &&
          second.lead.endsWith(".") &&
          second.core.toLowerCase() === after.toLowerCase()
        ) {
          pos += 2;
          continue;
        }
      }
    }
    return null;
  }
  return { count: pos - start };
}

export function applyTokenEdits(
  tokens: string[],
  edits: TokenEdit[]
): string[] {
  const result = [...tokens];
  for (let e = edits.length - 1; e >= 0; e--) {
    const edit = edits[e];
    result.splice(edit.at, edit.count, ...edit.put);
  }
  return result;
}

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

    let tokens = original.split(/\s+/).filter((t) => t.length > 0);
    const originalJoined = tokens.join(" ");

    for (const fix of fixes) {
      const edits = findTokenEdits(tokens, fix);
      tokens = applyTokenEdits(tokens, edits);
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

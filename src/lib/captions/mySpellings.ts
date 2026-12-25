// The user's own list of spellings, saved in localStorage, plus a clock-times switch.

import type { CaptionCue } from "@/lib/models/project";
import type { WordFix } from "@/lib/captions/fixEverywhere";
import { spellCues } from "@/lib/captions/spellCues";

export interface MySpellings {
  list: WordFix[];
  clock: boolean;
}

export const MY_SPELLINGS_KEY = "reelflow.mySpellings";
export const EMPTY_SPELLINGS: MySpellings = { list: [], clock: false };
export const MAX_SPELLINGS = 100;
export const MAX_SPELLING_LENGTH = 60;

function cleanSide(s: string): string {
  return s.trim().replace(/\s+/g, " ");
}

export function parseSpellings(raw: string | null): MySpellings {
  if (raw === null) {
    return { list: [], clock: false };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { list: [], clock: false };
  }
  if (typeof parsed !== "object" || parsed === null) {
    return { list: [], clock: false };
  }
  const obj = parsed as { list?: unknown; clock?: unknown };
  const list: WordFix[] = [];
  if (Array.isArray(obj.list)) {
    for (const entry of obj.list) {
      if (list.length >= MAX_SPELLINGS) {
        break;
      }
      if (typeof entry !== "object" || entry === null) {
        continue;
      }
      const e = entry as { from?: unknown; to?: unknown };
      if (typeof e.from !== "string" || typeof e.to !== "string") {
        continue;
      }
      const from = e.from.trim();
      const to = e.to.trim();
      if (from.length === 0 || to.length === 0) {
        continue;
      }
      list.push({ from, to });
    }
  }
  const clock = obj.clock === true;
  return { list, clock };
}

export function readMySpellings(): MySpellings {
  try {
    if (typeof localStorage === "undefined") {
      return { list: [], clock: false };
    }
    return parseSpellings(localStorage.getItem(MY_SPELLINGS_KEY));
  } catch {
    return { list: [], clock: false };
  }
}

export function saveMySpellings(value: MySpellings): void {
  try {
    if (typeof localStorage === "undefined") {
      return;
    }
    localStorage.setItem(
      MY_SPELLINGS_KEY,
      JSON.stringify({ list: value.list, clock: value.clock })
    );
  } catch {
    // ignore storage failures
  }
}

export function withSpelling(
  value: MySpellings,
  from: string,
  to: string
): { value: MySpellings } | { error: string } {
  const cleanFrom = cleanSide(from);
  const cleanTo = cleanSide(to);

  if (cleanFrom.length === 0) {
    return { error: "Type the word the way the captions write it." };
  }
  if (cleanTo.length === 0) {
    return { error: "Type how it should be spelled." };
  }
  if (cleanFrom.length > MAX_SPELLING_LENGTH || cleanTo.length > MAX_SPELLING_LENGTH) {
    return { error: "That is too long. Keep each side under 60 letters." };
  }
  if (cleanFrom === cleanTo) {
    return { error: "Both sides are the same." };
  }

  const lowerFrom = cleanFrom.toLowerCase();
  const existingIndex = value.list.findIndex(
    (entry) => cleanSide(entry.from).toLowerCase() === lowerFrom
  );

  if (existingIndex === -1 && value.list.length >= MAX_SPELLINGS) {
    return { error: "The list is full. Remove one first." };
  }

  const newEntry: WordFix = { from: cleanFrom, to: cleanTo };
  let list: WordFix[];
  if (existingIndex === -1) {
    list = [...value.list, newEntry];
  } else {
    list = value.list.map((entry, i) => (i === existingIndex ? newEntry : entry));
  }

  return { value: { list, clock: value.clock } };
}

export function withoutSpelling(value: MySpellings, from: string): MySpellings {
  const lowerFrom = cleanSide(from).toLowerCase();
  const list = value.list.filter(
    (entry) => cleanSide(entry.from).toLowerCase() !== lowerFrom
  );
  return { list, clock: value.clock };
}

export function applyMySpellings(
  cues: CaptionCue[],
  value?: MySpellings
): { cues: CaptionCue[]; changed: number } {
  const v = value ?? readMySpellings();
  if (v.list.length === 0 && v.clock === false) {
    return { cues, changed: 0 };
  }
  return spellCues(cues, v.list, { exact: true, clock: v.clock });
}

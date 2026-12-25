// A chat spelling fix that says "remember" is added to My spellings (Subtitles tool), so captions made
// later, on any video, get it right. Call this only where a change is REALLY applied, never from a preview.

import { useMySpellings } from "@/lib/captions/mySpellingsStore";

interface MaybeSpelling {
  type: string;
  from?: unknown;
  to?: unknown;
  remember?: unknown;
}

/** Saves every remembered spelling among the changes; returns how many were saved. */
export function rememberSpellings(changes: readonly MaybeSpelling[]): number {
  let saved = 0;
  for (const change of changes) {
    if (change.type !== "respell" || change.remember !== true) {
      continue;
    }
    if (typeof change.from !== "string" || typeof change.to !== "string") {
      continue;
    }
    if (useMySpellings.getState().add(change.from, change.to) === null) {
      saved++;
    }
  }
  return saved;
}

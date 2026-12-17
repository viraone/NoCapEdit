import type { HookMeasures } from "@/lib/coach/hookMeasures";
import type { CheckId } from "@/lib/coach/hookDetail";
import { firstSentence } from "@/lib/coach/hookOpening";
import { HOOK_TARGETS } from "@/lib/coach/hookVerdict";

export type FixKind = "title" | "captions" | "quiet" | "face" | "opening" | "safebox" | "note" | "titleSpot";

export function fixKindFor(id: CheckId): FixKind {
  switch (id) {
    case "face":
      return "face";
    case "captions":
      return "captions";
    case "words":
    case "title":
      return "title";
    case "sound":
      return "quiet";
    case "opening":
      return "opening";
    case "safebox":
      return "safebox";
    case "spoken":
    case "length":
    case "music":
    case "claims":
    case "framing":
    case "sentence":
    case "spelling":
      return "note";
    case "cover":
      return "titleSpot";
  }
}

export function quietStartCut(m: HookMeasures): number | null {
  if (m.openingLoudness === null) return null;
  if (m.openingLoudness >= HOOK_TARGETS.soundBad) return null;
  if (m.firstLoudAt === null) return null;
  const t = Math.round(m.firstLoudAt * 10) / 10;
  if (t < 0.2 || t > 5) return null;
  return t;
}

export function titleSuggestion(m: HookMeasures): string {
  let s = firstSentence(m.openingSpeech);
  s = s.replace(/[.?!,;:\s]+$/, "").replace(/^\s+/, "");
  const words = s.split(/\s+/).filter((w) => w.length > 0);
  const kept = words.slice(0, 8);
  return kept.join(" ");
}

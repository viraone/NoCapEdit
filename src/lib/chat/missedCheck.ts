import type { MissedAsk, MissedItem } from "@/lib/chat/chatBridge";
import { worthChecking } from "../../../desktop/lib/missedAsks.mjs";

export interface MissedState {
  state: "checking" | "done" | "failed";
  items: MissedItem[];
}

type PlanLike = { steps?: { summary: string }[]; refused: string[] } | undefined;

export function shouldCheckMissed(askText: string, proposal: PlanLike): boolean {
  if (!proposal || !proposal.steps || proposal.steps.length < 2) return false;
  return worthChecking(askText);
}

export function missedAskFor(
  askText: string,
  proposal: { steps?: { summary: string }[]; refused: string[] }
): MissedAsk {
  const message = askText.trim().slice(0, 8000);
  const steps: string[] = [];
  if (proposal.steps) {
    for (const step of proposal.steps) {
      const summary = step.summary.slice(0, 400);
      if (summary.length > 0) {
        steps.push(summary);
      }
      if (steps.length >= 40) break;
    }
  }
  const refused: string[] = [];
  for (const r of proposal.refused) {
    const cut = r.slice(0, 400);
    refused.push(cut);
    if (refused.length >= 20) break;
  }
  const ask: MissedAsk = { message, steps };
  if (refused.length > 0) {
    ask.refused = refused;
  }
  return ask;
}

// "Keep the exact same framing, banner and styling, and fix…" asks for no step, yet it came back listed as missed.
// Filtered on the way back: hiding the sentence from the check made it overlook steps that really were missing.
const KEEP_SAME = /^\s*keep\b[^\n]*?\bsame\b[^\n]*?(?=\bfix\b|$)/im;
const FILLER = new Set(["keep", "the", "exact", "same", "and", "a", "as", "is", "of"]);
const wordsOf = (text: string) => (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => !FILLER.has(w));

export function withoutKept(items: MissedItem[], askText: string): MissedItem[] {
  const kept = new Set(wordsOf(KEEP_SAME.exec(askText)?.[0] ?? ""));
  return items.filter((item) => {
    const words = wordsOf(item.asked);
    return !words.length || !words.every((w) => kept.has(w));
  });
}

const MUSIC_ONLY_WORDS = new Set([
  "add",
  "adding",
  "and",
  "some",
  "the",
  "a",
  "background",
  "music",
  "song",
  "it",
  "to",
  "video",
]);

export function withoutPlannedMusic(
  items: MissedItem[],
  steps: { summary: string }[] | undefined
): MissedItem[] {
  const hasMusicStep = (steps ?? []).some((s) =>
    s.summary.toLowerCase().startsWith("add music")
  );
  if (!hasMusicStep) return items;
  return items.filter((item) => {
    const words = (item.asked.toLowerCase().match(/[a-z0-9']+/g) ?? []);
    const hasMusicOrSong = words.some((w) => w === "music" || w === "song");
    if (!hasMusicOrSong) return true;
    const allAllowed = words.every((w) => MUSIC_ONLY_WORDS.has(w));
    return !allAllowed;
  });
}

export function withMissed<T extends { id: number; missed?: MissedState }>(
  thread: T[],
  messageId: number,
  missed: MissedState
): T[] {
  const index = thread.findIndex((m) => m.id === messageId);
  if (index === -1) return thread;
  const next = thread.slice();
  next[index] = { ...next[index], missed };
  return next;
}

export function withoutStaleChecks<T extends { missed?: MissedState }>(thread: T[]): T[] {
  let changed = false;
  const next = thread.map((m) => {
    if (m.missed && m.missed.state === "checking") {
      changed = true;
      const copy = { ...m };
      delete copy.missed;
      return copy;
    }
    return m;
  });
  if (!changed) return thread;
  return next;
}

export const CHECKING: MissedState = { state: "checking", items: [] };
export const FAILED: MissedState = { state: "failed", items: [] };

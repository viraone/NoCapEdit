import { create } from "zustand";
import { parseClock } from "@/lib/chat/areas/shared";

export type HeardLine = { start: number; end: number; text: string };
export type OpeningAsk = { projectId: string; start: number; end: number; words: string; at: number };
export type FoundOpening = { start: number; end: number; words: string } | { refused: string };

function clock(t: number): string {
  const total = Math.floor(t);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]/g, " ")
    .replace(/ +/g, " ")
    .trim();
}

export const usePickAsk = create<{
  lines: Record<string, HeardLine[]>;
  setLines: (projectId: string, lines: HeardLine[]) => void;
  ask: OpeningAsk | null;
  request: (a: { projectId: string; start: number; end: number; words: string }, now?: number) => void;
  take: (projectId: string, now?: number) => OpeningAsk | null;
  forget: () => void;
}>((set, get) => ({
  lines: {},
  setLines: (projectId, lines) => {
    const next = { ...get().lines };
    if (lines.length === 0) {
      delete next[projectId];
    } else {
      next[projectId] = lines;
    }
    set({ lines: next });
  },
  ask: null,
  request: (a, now) => {
    set({ ask: { ...a, at: now ?? Date.now() } });
  },
  take: (projectId, now) => {
    const ask = get().ask;
    if (!ask) {
      return null;
    }
    const t = now ?? Date.now();
    if (t - ask.at > 10000) {
      set({ ask: null });
      return null;
    }
    if (ask.projectId !== projectId) {
      return null;
    }
    set({ ask: null });
    return ask;
  },
  forget: () => {
    set({ ask: null });
  },
}));

export function heardFacts(lines: HeardLine[] | undefined, hasCaptions: boolean): string {
  if (hasCaptions || !lines || lines.length === 0) {
    return "";
  }
  const sorted = [...lines].sort((a, b) => a.start - b.start);
  let text = "\nWHAT IS SAID (the coach heard these lines in the video's sound, so the words ARE known: quote them with their times. The project still has no captions, so a change that searches or edits captions will be refused: do not propose one, say captions must be made first):\n";
  for (const line of sorted) {
    const row = `${clock(line.start)} ${line.text.trim()}\n`;
    if (text.length + row.length > 6000) {
      text += "(the rest is left out)\n";
      return text;
    }
    text += row;
  }
  return text;
}

export function findOpening(lines: HeardLine[], e: { at?: unknown; to?: unknown; words?: unknown }): FoundOpening {
  if (lines.length === 0) {
    return { refused: "The coach has not listened to this video yet." };
  }
  const sorted = [...lines].sort((a, b) => a.start - b.start);
  let first: HeardLine | null = null;
  const at = parseClock(e.at);
  if (at !== null) {
    let best: HeardLine | null = null;
    let bestDist = Infinity;
    for (const line of sorted) {
      const dist = Math.abs(line.start - at);
      if (dist < bestDist) {
        bestDist = dist;
        best = line;
      }
    }
    if (best && bestDist <= 1.5) {
      first = best;
    }
    if (!first) {
      first = sorted.find((line) => line.start - 0.3 <= at && at < line.end) ?? null;
    }
    if (!first && best && bestDist <= 2.5) {
      first = best;
    }
    if (!first) {
      return { refused: `No line of the video starts at ${clock(at)}.` };
    }
  } else if (typeof e.words === "string" && norm(e.words).length >= 8) {
    const nw = norm(e.words);
    for (const line of sorted) {
      const nt = norm(line.text);
      if ((nw.includes(nt) && nt.length >= 8) || nt.includes(nw)) {
        first = line;
        break;
      }
    }
    if (!first) {
      return { refused: "No line of the video says that." };
    }
  } else {
    return { refused: "It suggested something that is not possible here yet." };
  }

  const firstIndex = sorted.indexOf(first);
  const taken: HeardLine[] = [first];
  const to = parseClock(e.to);
  for (let i = firstIndex + 1; i < sorted.length; i++) {
    const next = sorted[i];
    const last = taken[taken.length - 1];
    if (next.start - last.end > 1.5) {
      break;
    }
    if (next.end - first.start > 15) {
      break;
    }
    const toOk = to !== null && next.end <= to + 0.5;
    const wordsOk =
      typeof e.words === "string" &&
      norm(e.words).includes(norm(next.text)) &&
      norm(next.text).length >= 4;
    if (!toOk && !wordsOk) {
      break;
    }
    taken.push(next);
  }
  const last = taken[taken.length - 1];
  if (last.end - first.start > 15) {
    return { refused: `That line is ${Math.round(last.end - first.start)} s long, too long for an Opening.` };
  }
  const words = taken.map((l) => l.text.trim()).join(" ");
  return { start: first.start, end: last.end, words };
}

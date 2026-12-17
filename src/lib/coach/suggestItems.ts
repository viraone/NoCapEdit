import type { Leftover } from "@/lib/coach/leftovers";
import type { AddPlan } from "@/lib/coach/addPlan";

export type Addition = { key: string; start: number; end: number; text: string; after: number | null; title: string; why: string };

export function toAdditions(shots: Leftover[], pieces: { outPoint: number }[], add: { ids: number[]; after: number; title: string; why: string }[]): Addition[] {
  const result: Addition[] = [];
  for (const entry of add) {
    const selected = shots.filter(s => entry.ids.includes(s.id));
    if (selected.length !== entry.ids.length) continue;

    const sorted = [...selected].sort((a, b) => a.start - b.start);
    const first = sorted[0];
    const last = sorted[sorted.length - 1];

    const start = Math.max(0, first.start - 0.15);
    const end = last.end + 0.25;
    const text = sorted.map(s => s.text).join(" ").trim();

    if (/\$\s?\d|\b\d+\s?(dollars|bucks)\b/i.test(text)) continue;

    const after = entry.after >= 1 ? pieces[Math.min(entry.after, pieces.length) - 1].outPoint : null;
    const key = `${first.id}-${last.id}`;

    result.push({ key, start, end, text, after, title: entry.title, why: entry.why });
  }
  return result;
}

export function planFor(a: Addition, pieces: { start: number; end: number; inPoint: number; outPoint: number }[], words: { text: string; start: number; end: number }[]): Extract<AddPlan, { ok: true }> {
  let at = 0;
  if (a.after !== null) {
    const piece = pieces.find(p => Math.abs(p.outPoint - a.after!) < 0.1);
    if (piece) {
      at = piece.end;
    } else if (pieces.length > 0) {
      at = pieces[pieces.length - 1].end;
    }
  }

  let after = "";
  if (at !== 0) {
    const piece = pieces.find(p => Math.abs(p.end - at) < 0.05);
    if (piece) {
      const pieceWords = words.filter(w => w.start >= piece.inPoint - 0.05 && w.start < piece.outPoint - 0.05);
      const last4 = pieceWords.slice(-4);
      after = last4.map(w => w.text).join(" ");
    }
  }

  const selectedWords = words.filter(w => {
    const mid = (w.start + w.end) / 2;
    return mid >= a.start && mid <= a.end;
  });

  return {
    ok: true,
    start: a.start,
    end: a.end,
    at,
    after,
    text: a.text,
    words: selectedWords,
    missing: [],
    price: false,
  };
}

export function alreadyIn(a: Addition, pieces: { inPoint: number; outPoint: number }[]): boolean {
  const len = a.end - a.start;
  if (len <= 0) return true;
  let covered = 0;
  for (const p of pieces) {
    const lo = Math.max(a.start, p.inPoint);
    const hi = Math.min(a.end, p.outPoint);
    if (hi > lo) covered += hi - lo;
  }
  return covered / len >= 0.6;
}

export function stillToFix(cues: { start: number; text: string }[]): { at: number; from: string; to: string }[] {
  const result: { at: number; from: string; to: string }[] = [];
  for (const c of cues) {
    if (/purified air/i.test(c.text)) {
      result.push({ at: c.start, from: "purified air", to: "Purrified Air" });
    }
    if (/glitter box/i.test(c.text)) {
      result.push({ at: c.start, from: "glitter box", to: "litter box" });
    }
  }
  return result;
}

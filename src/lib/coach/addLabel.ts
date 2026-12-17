import type { AddPlan, ReelPiece } from "@/lib/coach/addPlan";
import type { SourceWord } from "@/lib/coach/findQuote";

export type AddLabel = { what: string; where: string; between: string; total: string };

function mmss(t: number): string {
  const total = Math.floor(t);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function startsWithText(piece: ReelPiece, words: SourceWord[]): string {
  const pieceWords = words
    .filter((w) => w.start >= piece.inPoint - 0.05 && w.start < piece.outPoint)
    .slice(0, 4);
  if (pieceWords.length === 0) return "";
  return ` (starts “${pieceWords.map((w) => w.text).join(" ")}”)`;
}

export function describeAdd(
  plan: Extract<AddPlan, { ok: true }>,
  pieces: ReelPiece[],
  words: SourceWord[]
): AddLabel {
  const len = plan.end - plan.start;
  const reelEnd = pieces.length > 0 ? pieces[pieces.length - 1].end : 0;

  const what = `Adds about ${Math.round(len)} s from your original video, ${mmss(plan.start)} to ${mmss(plan.end)}.`;
  const where = `It goes in at ${mmss(plan.at)} of your reel.`;
  const total = `Your reel grows from ${mmss(reelEnd)} to ${mmss(reelEnd + len)}.`;

  const endsWith = plan.after ? ` (ends “${plan.after}”)` : "";

  let between: string;
  const k = pieces.findIndex((p) => Math.abs(p.end - plan.at) <= 0.1);
  if (k !== -1) {
    if (k < pieces.length - 1) {
      between = `Between scene ${k + 1}${endsWith} and scene ${k + 2}${startsWithText(pieces[k + 1], words)}.`;
    } else {
      between = `At the very end, after scene ${k + 1}${endsWith}.`;
    }
  } else if (Math.abs(plan.at) <= 0.1 || pieces.length === 0) {
    between = `At the very start, before scene 1${pieces.length > 0 ? startsWithText(pieces[0], words) : ""}.`;
  } else {
    const i = pieces.findIndex((p) => p.start <= plan.at && plan.at < p.end);
    between = `Inside scene ${i + 1}, at ${mmss(plan.at)}.`;
  }

  return { what, where, between, total };
}

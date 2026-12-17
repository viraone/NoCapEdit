import type { AddPlan, ReelPiece } from "@/lib/coach/addPlan";
import type { SourceWord } from "@/lib/coach/findQuote";

export type AddLabel = { goes: string; result: string; from: string };

function mmss(t: number): string {
  const total = Math.floor(t);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function firstWords(piece: ReelPiece, words: SourceWord[]): string {
  const pieceWords = words
    .filter((w) => w.start >= piece.inPoint - 0.05 && w.start < piece.outPoint)
    .slice(0, 4);
  if (pieceWords.length === 0) return "";
  return pieceWords.map((w) => w.text).join(" ");
}

export function describeAdd(
  plan: Extract<AddPlan, { ok: true }>,
  pieces: ReelPiece[],
  words: SourceWord[]
): AddLabel {
  const len = plan.end - plan.start;
  const reelEnd = pieces.length > 0 ? pieces[pieces.length - 1].end : 0;

  const from = `From ${mmss(plan.start)} in your full video.`;
  const result = `Your reel goes from ${mmss(reelEnd)} to about ${mmss(reelEnd + len)}.`;

  let goes: string;
  const k = pieces.findIndex((p) => Math.abs(p.end - plan.at) <= 0.1);
  if (k !== -1) {
    const afterPart = plan.after ? `“${plan.after.replace(/[.!?,…]+$/, "")}”` : `clip ${k + 1}`;
    if (k < pieces.length - 1) {
      const nextPiece = pieces[k + 1];
      const fw = firstWords(nextPiece, words);
      const beforePart = fw ? `“${fw}”` : `clip ${k + 2}`;
      goes = `Goes in at ${mmss(plan.at)} of your reel, after ${afterPart} and before ${beforePart}.`;
    } else {
      goes = `Goes in at the very end of your reel (${mmss(plan.at)}), after ${afterPart}.`;
    }
  } else if (Math.abs(plan.at) <= 0.1 || pieces.length === 0) {
    let beforePart = "everything";
    if (pieces.length > 0) {
      const fw = firstWords(pieces[0], words);
      if (fw) beforePart = `“${fw}”`;
    }
    goes = `Goes in at the very start of your reel, before ${beforePart}.`;
  } else {
    const i = pieces.findIndex((p) => p.start <= plan.at && plan.at < p.end);
    goes = `Goes in at ${mmss(plan.at)} of your reel, in the middle of clip ${i + 1}.`;
  }

  return { goes, result, from };
}

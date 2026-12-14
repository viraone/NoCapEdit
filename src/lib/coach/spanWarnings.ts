import { textOf, wordsIn, type Word } from "@/lib/coach/editPiece";
import { lineFlags } from "../../../desktop/lib/cutPieces.mjs";
import { startsFine, endsFine } from "./editedPick";

type Span = { start: number; end: number };

const EDGE_SECONDS = 0.01;

function moved(edge: number, before: number): boolean {
  return Math.abs(edge - before) > EDGE_SECONDS;
}

export function spanWarnings(
  words: Word[],
  span: Span,
  original: Span,
  isFirst: boolean
): string[] {
  const inside = wordsIn(words, span);
  if (inside.length === 0) return ["No words in this section"];

  const warnings: string[] = [];
  const startMoved = moved(span.start, original.start);
  const endMoved = moved(span.end, original.end);

  if (startMoved && !startsFine(words, span)) {
    warnings.push("Starts partway through a sentence");
  }
  if (endMoved && !endsFine(words, span)) {
    warnings.push("Stops partway through a sentence");
  }

  const flags = lineFlags(textOf(words, span));
  if (flags.claim) warnings.push("Says a word TikTok may not like");
  if (flags.price) warnings.push("Says a price");

  if (isFirst && startMoved) {
    if (flags.leansBack || flags.noStart) {
      warnings.push("The first line carries on from something said before, so a new viewer won't follow it");
    } else if (!flags.namesSubject) {
      warnings.push("The first line doesn't say what the video is about");
    }
  }

  return warnings;
}

import type { BestPart, CutCheck, CutPieceInfo } from "@/lib/chat/chatBridge";
import { textOf, wordsIn, type Word, type Span } from "@/lib/coach/editPiece";
import { lengthOf } from "@/lib/coach/spanParts";
import { lineFlags } from "../../../desktop/lib/cutPieces.mjs";

const EDGE_SECONDS = 0.005;
const SENTENCE_END = /[.!?]["')\]]?\s*$/;
const FILLER = /^(so|okay|ok|well|alright)[,.]?$/i;

function moved(edge: number, before: number): boolean {
  return Math.abs(edge - before) > EDGE_SECONDS;
}

// A moved start is fine when every earlier word back to a sentence end is a filler.
export function startsFine(words: Word[], span: Span): boolean {
  const inside = wordsIn(words, span);
  if (inside.length === 0) return true;
  let at = words.indexOf(inside[0]) - 1;
  while (at >= 0 && !SENTENCE_END.test(words[at].text.trim())) {
    if (!FILLER.test(words[at].text.trim())) return false;
    at -= 1;
  }
  return true;
}

export function endsFine(words: Word[], span: Span): boolean {
  const inside = wordsIn(words, span);
  if (inside.length === 0) return true;
  return SENTENCE_END.test(inside[inside.length - 1].text.trim());
}

function openingCheck(piece: CutPieceInfo, badStart: boolean): CutCheck {
  const label = "The opening makes sense on its own";
  if (badStart) {
    return { id: "opening", label, state: "fail", note: "It points back to something" };
  }
  const flags = lineFlags(piece.words);
  if (flags.leansBack || flags.noStart) {
    return { id: "opening", label, state: "fail", note: "It points back to something" };
  }
  if (!flags.namesSubject) {
    return { id: "opening", label, state: "fail", note: "It does not say what it is about" };
  }
  if (flags.vague) {
    const firstWord = piece.words.trim().split(/\s+/)[0].toLowerCase();
    return { id: "opening", label, state: "check", note: `Starts with "${firstWord}"` };
  }
  return { id: "opening", label, state: "pass", note: "" };
}

function cutsDiffer(a: { cuts?: { start: number; end: number }[] }, b: { cuts?: { start: number; end: number }[] }): boolean {
  const ac = a.cuts ?? [];
  const bc = b.cuts ?? [];
  if (ac.length !== bc.length) return true;
  for (let i = 0; i < ac.length; i++) {
    if (Math.abs(ac[i].start - bc[i].start) > 0.001 || Math.abs(ac[i].end - bc[i].end) > 0.001) {
      return true;
    }
  }
  return false;
}

export function editedPick(original: BestPart, spans: Span[], words: Word[], range: { min: number; max: number }, approved?: boolean[]): BestPart {
  const pieces = original.pieces.map((piece, j) => {
    const span = spans[j];
    if (!span) return piece;
    const edgeMoved = moved(span.start, piece.start) || moved(span.end, piece.end);
    const cutsChanged = cutsDiffer(span, piece);
    if (!edgeMoved && !cutsChanged) return piece;
    const text = textOf(words, span);
    const newPiece: CutPieceInfo = { ...piece, start: span.start, end: span.end, words: text.charAt(0).toUpperCase() + text.slice(1) };
    if (span.cuts && span.cuts.length > 0) {
      newPiece.cuts = span.cuts.map(c => ({ start: c.start, end: c.end }));
    } else {
      delete newPiece.cuts;
    }
    return newPiece;
  });

  if (pieces.every((piece, j) => piece === original.pieces[j])) return original;

  const first = pieces[0];
  const last = pieces[pieces.length - 1];
  const total = pieces.reduce((sum, piece, j) => {
    const span = spans[j];
    return sum + (span ? lengthOf(span) : piece.end - piece.start);
  }, 0);
  const flags = pieces.map((piece) => lineFlags(piece.words));

  let halfSentence = false;
  for (let j = 0; j < pieces.length; j++) {
    const span = spans[j];
    if (!span) continue;
    if (approved?.[j] === true) continue;
    if (moved(span.start, original.pieces[j].start) && !startsFine(words, span)) halfSentence = true;
    if (moved(span.end, original.pieces[j].end) && !endsFine(words, span)) halfSentence = true;
  }

  const oldSentences = original.checks.find((check) => check.id === "sentences");
  const changed = new Map<string, CutCheck>([
    [
      "length",
      {
        id: "length",
        label: `${range.min} to ${range.max} seconds`,
        state: total >= range.min && total <= range.max ? "pass" : "fail",
        note: `${Math.round(total)} s`,
      },
    ],
    [
      "claims",
      { id: "claims", label: "No banned words said", state: flags.some((f) => f.claim) ? "fail" : "pass", note: "" },
    ],
    [
      "prices",
      { id: "prices", label: "No prices", state: flags.some((f) => f.price) ? "fail" : "pass", note: "" },
    ],
  ]);

  if (halfSentence) {
    changed.set("sentences", {
      id: "sentences",
      label: "No half sentences",
      state: "check",
      note: "A piece starts or ends partway through a sentence",
    });
  } else if (oldSentences) {
    changed.set("sentences", oldSentences);
  }

  const firstSpan = spans[0];
  if (firstSpan && (moved(firstSpan.start, original.pieces[0].start) || moved(firstSpan.end, original.pieces[0].end))) {
    const badStart = moved(firstSpan.start, original.pieces[0].start) && !startsFine(words, firstSpan);
    changed.set("opening", openingCheck(first, badStart));
  }

  return {
    ...original,
    start: first.start,
    end: last.end,
    words: pieces.map((piece) => piece.words).join(" … "),
    pieces,
    checks: original.checks.map((check) => changed.get(check.id) ?? check),
  };
}

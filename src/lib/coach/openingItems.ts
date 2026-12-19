import type { Word } from "./editPiece";
import type { Part } from "./openingLab";
import { playOrder } from "./hookView";
import { partsOf, lengthOf } from "./spanParts";
import { firstSeconds, problemWord, payoffSplit } from "./openingLab";
import { sectionChoices, swapPiece } from "./sectionChoices";

export type AuditionItem<P> = {
  id: string;
  title: string;
  parts: Part[];
  caption: string;
  facts: string[];
  pieces: P[] | null;
};

function buildItem<P extends { start: number; end: number; words: string; label?: string; cuts?: Part[] }>(
  id: string,
  title: string,
  pieces: P[],
  hookFirst: boolean,
  words: Word[],
  facts: string[]
): AuditionItem<P> {
  const order = playOrder(pieces, hookFirst);
  const playedParts = order.flatMap((i) => partsOf(pieces[i]));
  const parts = firstSeconds(playedParts, 3);

  const captionWords: string[] = [];
  const seen = new Set<Word>();
  for (const part of parts) {
    for (const w of words) {
      const mid = (w.start + w.end) / 2;
      if (mid >= part.start && mid < part.end && !seen.has(w)) {
        seen.add(w);
        captionWords.push(w.text);
        if (captionWords.length === 6) break;
      }
    }
    if (captionWords.length === 6) break;
  }
  const caption = captionWords.join(" ");

  const pw = problemWord(words, parts);
  const fact0 = pw ? `Says “${pw.word}” at ${pw.at} s` : "No problem word in the first 3 s";

  return {
    id,
    title,
    parts,
    caption,
    facts: [fact0, ...facts],
    pieces,
  };
}

export function openingItems<P extends { start: number; end: number; words: string; label?: string; cuts?: Part[] }>(
  pieces: P[],
  words: Word[],
  gaps: Part[],
  hookFirst: boolean,
  banned: string[]
): AuditionItem<P>[] {
  const items: AuditionItem<P>[] = [];

  // 1. "now" item
  const order = playOrder(pieces, hookFirst);
  const firstIdx = order[0];
  const firstPiece = pieces[firstIdx];
  const len = Math.round(lengthOf(firstPiece));
  const nowItem = buildItem("now", "As it is now", pieces, hookFirst, words, [`Opening is ${len} s`]);
  nowItem.pieces = null;
  items.push(nowItem);

  // 2. "payoff" item
  if (hookFirst) {
    const split = payoffSplit(pieces, words, gaps);
    if (split) {
      const fact1 = split.dropped !== "" ? `Drops “${split.dropped}”` : "Moves the result to the front";
      const payoffItem = buildItem("payoff", "Payoff first", split.pieces, hookFirst, words, [fact1]);
      items.push(payoffItem);
    }
  }

  // 3. "choice" items
  const choices = sectionChoices(words, "Opening", pieces, 2, banned);
  const firstPlayIdx = order[0];

  for (let i = 0; i < choices.length && i < 2; i++) {
    const choice = choices[i];
    const newPieces = swapPiece(pieces, firstPlayIdx, choice, true);
    const fact1 = `${Math.round(lengthOf(choice))} s line`;
    const choiceItem = buildItem(`choice-${i}`, "Another line", newPieces, hookFirst, words, [fact1]);
    items.push(choiceItem);
  }

  return items;
}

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
  badge: string;
  line: string;
  from: number;
  opening: { words: string; start: number; end: number };
};

function getLine(playedParts: Part[], words: Word[]): string {
  const seen = new Set<Word>();
  const lineWords: string[] = [];
  for (const part of playedParts) {
    for (const w of words) {
      const mid = (w.start + w.end) / 2;
      if (mid >= part.start && mid < part.end && !seen.has(w)) {
        seen.add(w);
        lineWords.push(w.text);
        if (/[.?!]$/.test(w.text)) {
          if (lineWords.length > 14) {
            return lineWords.slice(0, 14).join(" ") + "…";
          }
          return lineWords.join(" ");
        }
      }
    }
  }
  if (lineWords.length > 14) {
    return lineWords.slice(0, 14).join(" ") + "…";
  }
  return lineWords.join(" ");
}

function getTitle(id: string, line: string): string {
  if (id === "now") return "Your opening now";
  if (id === "payoff") return "Start with the result";
  
  const normLine = line.replace(/’/g, "'").toLowerCase();
  
  if (normLine.endsWith("?")) return "Start with a question";
  if (/\b(forget|forgot|doesn't smell|don't smell|no smell|no odor)\b/.test(normLine)) return "Start with the result";
  if (/\b(odor|odour|smell|smells|stink|stinks|stench|ammonia)\b/.test(normLine)) return "Start with the smell";
  if (/\b(use|used|uses|using|filter)\b/.test(normLine)) return "Start with what it's for";
  if (/\b(cat|cats|kitten|kittens|dog|dogs|pet|pets)\b|\bwe also have\b/.test(normLine)) return "Start with the pets";
  
  return "Start with a different line";
}

function buildItem<P extends { start: number; end: number; words: string; label?: string; cuts?: Part[] }>(
  id: string,
  title: string,
  pieces: P[],
  hookFirst: boolean,
  words: Word[],
  facts: string[],
  badge: string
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
  const fact0 = pw ? `Says “${pw.word}” at ${pw.at} s` : "No smell or odor in the first 3 s";

  const line = getLine(playedParts, words);
  const from = Math.round(playedParts[0].start);
  const finalTitle = getTitle(id, line);

  let openingStart: number;
  let openingEnd: number;
  if (pieces.length > 0) {
    const firstPiece = pieces[0];
    openingStart = firstPiece.start;
    openingEnd = firstPiece.end;
  } else {
    openingStart = playedParts[0].start;
    openingEnd = playedParts[playedParts.length - 1].end;
  }

  const openingWords: string[] = [];
  const openingSeen = new Set<Word>();
  for (const w of words) {
    const mid = (w.start + w.end) / 2;
    if (mid >= openingStart && mid < openingEnd && !openingSeen.has(w)) {
      openingSeen.add(w);
      openingWords.push(w.text);
    }
  }
  const opening = {
    words: openingWords.join(" "),
    start: openingStart,
    end: openingEnd,
  };

  return {
    id,
    title: finalTitle,
    parts,
    caption,
    facts: [fact0, ...facts],
    pieces,
    badge,
    line,
    from,
    opening,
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
  const nowItem = buildItem("now", "", pieces, hookFirst, words, [`${len} s long`], "Now");
  nowItem.pieces = null;
  items.push(nowItem);

  // 2. "payoff" item
  if (hookFirst) {
    const split = payoffSplit(pieces, words, gaps);
    if (split) {
      const fact1 = split.dropped !== "" ? `Leaves out “${split.dropped}”` : "Moves the result to the front";
      const payoffItem = buildItem("payoff", "", split.pieces, hookFirst, words, [fact1], "Option 1");
      items.push(payoffItem);
    }
  }

  // 3. "choice" items
  const choices = sectionChoices(words, "Opening", pieces, 2, banned);
  const firstPlayIdx = order[0];
  let optionCount = items.length; // "now" is 1, "payoff" might be 2

  for (let i = 0; i < choices.length && i < 2; i++) {
    const choice = choices[i];
    const newPieces = swapPiece(pieces, firstPlayIdx, choice, true);
    const fact1 = `${Math.round(lengthOf(choice))} s long`;
    const badge = `Option ${optionCount}`;
    const choiceItem = buildItem(`choice-${i}`, "", newPieces, hookFirst, words, [fact1], badge);
    items.push(choiceItem);
    optionCount++;
  }

  return items;
}

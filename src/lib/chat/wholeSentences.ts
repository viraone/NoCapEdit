import { startsFine, endsFine } from "@/lib/coach/editedPick";
import { wordsIn, type Word } from "@/lib/coach/editPiece";
import { type Span } from "@/lib/chat/reelRanges";

export interface SentenceOffer {
  parts: Span[];
  notes: string[];
  changed: boolean;
}

export function wholeSentenceParts(
  parts: Span[],
  words: Word[],
  clock: (t: number) => string,
  limit = 3
): SentenceOffer {
  const notes: string[] = [];
  const result: Span[] = [];
  let changed = false;

  if (words.length === 0) {
    return { parts: parts.map((p) => ({ from: p.from, to: p.to })), notes: [], changed: false };
  }

  let prevTo = 0;

  for (let n = 0; n < parts.length; n++) {
    const part = parts[n];
    const nextFrom = n + 1 < parts.length ? parts[n + 1].from : Infinity;

    const inside = wordsIn(words, { start: part.from, end: part.to });

    if (inside.length === 0) {
      result.push({ from: part.from, to: part.to });
      prevTo = part.to;
      continue;
    }

    let from = part.from;
    let to = part.to;

    // START
    if (!startsFine(words, { start: part.from, end: part.to })) {
      const i = words.indexOf(inside[0]);
      let newFrom: number | null = null;

      // EARLIER first
      for (let k = i - 1; k >= 0; k--) {
        if (part.from - words[k].start > limit) break;
        if (words[k].start < prevTo) break;
        if (startsFine(words, { start: words[k].start, end: part.to })) {
          newFrom = words[k].start;
          break;
        }
      }

      // LATER if none
      if (newFrom === null) {
        for (let k = i + 1; k < words.length; k++) {
          if (words[k].start - part.from > limit) break;
          if (words[k].start > part.to - 1) break;
          if (startsFine(words, { start: words[k].start, end: part.to })) {
            newFrom = words[k].start;
            break;
          }
        }
      }

      if (newFrom !== null) {
        notes.push(
          `The part at ${clock(part.from)} starts in the middle of a sentence. It would start at ${clock(newFrom)} instead.`
        );
        from = newFrom;
      } else {
        notes.push(
          `The part at ${clock(part.from)} starts in the middle of a sentence, and no sentence starts within ${limit} seconds of it.`
        );
      }
    }

    // END (use the start decided above as from)
    if (!endsFine(words, { start: from, end: part.to })) {
      const insideForEnd = wordsIn(words, { start: from, end: part.to });
      const lastWord = insideForEnd[insideForEnd.length - 1];
      const j = words.indexOf(lastWord);
      let newTo: number | null = null;

      // LATER first
      for (let m = j + 1; m < words.length; m++) {
        if (words[m].end - part.to > limit) break;
        if (words[m].end > nextFrom) break;
        if (endsFine(words, { start: from, end: words[m].end })) {
          newTo = words[m].end;
          break;
        }
      }

      // EARLIER if none
      if (newTo === null) {
        for (let m = j - 1; m >= 0; m--) {
          if (part.to - words[m].end > limit) break;
          if (words[m].end < from + 1) break;
          if (endsFine(words, { start: from, end: words[m].end })) {
            newTo = words[m].end;
            break;
          }
        }
      }

      if (newTo !== null) {
        notes.push(
          `The part at ${clock(part.from)} stops in the middle of a sentence. It would end at ${clock(newTo)} instead of ${clock(part.to)}.`
        );
        to = newTo;
      } else {
        notes.push(
          `The part at ${clock(part.from)} stops in the middle of a sentence, and no sentence ends within ${limit} seconds of it.`
        );
      }
    }

    // A start rounds down and an end rounds up, so rounding never shaves a word.
    const roundedFrom = Math.floor(from * 100 + 1e-6) / 100;
    const roundedTo = Math.ceil(to * 100 - 1e-6) / 100;

    if (roundedFrom !== part.from || roundedTo !== part.to) {
      changed = true;
    }

    result.push({ from: roundedFrom, to: roundedTo });
    prevTo = roundedTo;
  }

  return { parts: result, notes, changed };
}

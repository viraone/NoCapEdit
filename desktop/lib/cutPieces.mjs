// Pure helpers for cutting caption fragments into clean, self-contained pieces.
// Imports sentenceLines from ./bestPart.mjs.

import { sentenceLines } from "./bestPart.mjs";

/**
 * @typedef {{ start: number, end: number, text: string }} CutLine
 * @typedef {{ start: number, end: number, text: string, wholeStart: boolean, wholeEnd: boolean }} CutPiece
 */

/**
 * Merges caption fragments into sentences via sentenceLines, then splits any sentence containing
 * ", but " (case-insensitive) when both sides have at least 4 words. Returns pieces with
 * wholeStart/wholeEnd flags.
 * @param {CutLine[]} lines
 * @returns {CutPiece[]}
 */
export function clauseLines(lines) {
  const sentences = sentenceLines(lines);
  const result = [];
  for (const s of sentences) {
    const trimmed = s.text.trim();
    const wholeEnd = /[.!?]["')\]]?\s*$/.test(trimmed);
    const butMatch = s.text.match(/,\s*but\s+/i);
    if (butMatch) {
      const commaIdx = butMatch.index;
      const before = s.text.slice(0, commaIdx + 1);
      const after = s.text.slice(butMatch.index + butMatch[0].length);
      const beforeWords = before.trim().split(/\s+/).filter(Boolean).length;
      const afterWords = after.trim().split(/\s+/).filter(Boolean).length;
      if (beforeWords >= 4 && afterWords >= 4) {
        const duration = s.end - s.start;
        const textLen = s.text.length;
        const firstEnd = s.start + (commaIdx + 1) / textLen * duration;
        const secondStart = s.start + (butMatch.index + butMatch[0].length) / textLen * duration;
        result.push({ start: s.start, end: firstEnd, text: before, wholeStart: true, wholeEnd: false, afterBut: false });
        result.push({ start: secondStart, end: s.end, text: after, wholeStart: false, wholeEnd, afterBut: true });
        continue;
      }
    }
    result.push({ start: s.start, end: s.end, text: s.text, wholeStart: true, wholeEnd, afterBut: false });
  }
  return result;
}

/**
 * Flags a text for risky claim, price mention, leaning back, vague reference, naming the subject, or list reference.
 * @param {string} text
 * @returns {{ claim: boolean, price: boolean, leansBack: boolean, vague: boolean, namesSubject: boolean, listRef: boolean }}
 */
export function lineFlags(text) {
  const claim = /\b100\s*%|\b100\s+percent\b|\bcompletely\s+(?:erase|eliminate|remove)[sd]?\b|\b(?:health|allerg|asthma|medical)\w*|\bbest\b|\beradicat(?:e|es|ed|ing)\b|\beliminat(?:e|es|ed|ing)\b|\bcure[sd]?\b|\bkill(?:s|ed|ing)?\s+(?:germs|bacteria|viruses|virus|mold)\b/i.test(text);
  const price = /\$\s*\d/.test(text) || /\d+\s*(?:dollars|bucks)/i.test(text);
  const lower = text.toLowerCase();
  const leansBack =
    /\b(next|also|instead)\b/.test(lower) ||
    lower.includes("on this list") ||
    lower.includes("other ones") ||
    lower.includes("as i said") ||
    lower.includes("as i mentioned") ||
    /^(?:and|but|so|or|then|because)\b/.test(lower) ||
    /^(?:it|they|these|those|that)\b/i.test(text);
  const vague = /^(?:this|that|it|these|those|they)\b/i.test(text);
  const namesSubject = /\b(cat|cats|kitten|litter|odor|odors|odour|smell|smells|smelly|purifier|filter)\b/i.test(text);
  const listRef =
    lower.includes("on this list") ||
    lower.includes("other ones") ||
    lower.includes("next recommendation") ||
    lower.includes("next one") ||
    lower.includes("next tip") ||
    lower.includes("next product");
  return { claim, price, leansBack, vague, namesSubject, listRef };
}

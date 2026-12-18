// Pure helpers for cutting caption fragments into clean, self-contained pieces.
// Imports sentenceLines from ./bestPart.mjs.

import { sentenceLines } from "./bestPart.mjs";

/**
 * @typedef {{ start: number, end: number, text: string, words?: { text: string, start: number, end: number }[] }} CutLine
 * @typedef {{ start: number, end: number, text: string, wholeStart: boolean, wholeEnd: boolean, afterBut?: boolean }} CutPiece
 */

function normalizeWord(text) {
  return text.trim().toLowerCase().replace(/[.,!?;:"'()\[\]]/g, "");
}

function applyWordTimes(clauses, lines) {
  const allWords = [];
  for (const line of lines) {
    if (line.words && line.words.length > 0) {
      for (const w of line.words) {
        allWords.push({ text: w.text, start: w.start, end: w.end });
      }
    }
  }

  let wordIdx = 0;
  const result = [];

  for (const c of clauses) {
    const clauseWords = c.text.trim().split(/\s+/).filter(Boolean);
    const normClause = clauseWords.map(normalizeWord);

    let matched = false;
    let startIdx = wordIdx;
    let endIdx = -1;

    for (let i = startIdx; normClause.length > 0 && i <= allWords.length - normClause.length; i++) {
      let ok = true;
      for (let j = 0; j < normClause.length; j++) {
        if (normalizeWord(allWords[i + j].text) !== normClause[j]) {
          ok = false;
          break;
        }
      }
      if (ok) {
        matched = true;
        startIdx = i;
        endIdx = i + normClause.length - 1;
        break;
      }
    }

    if (matched) {
      wordIdx = endIdx + 1;
      const matchedWords = allWords.slice(startIdx, endIdx + 1);
      const trimmed = trimClause(matchedWords);
      const copy = {
        start: trimmed.start,
        end: trimmed.end,
        text: trimmed.start === matchedWords[0].start && trimmed.end === matchedWords[matchedWords.length - 1].end ? c.text : trimmed.text,
        wholeStart: c.wholeStart,
        wholeEnd: trimmed.wholeEnd,
        afterBut: c.afterBut,
      };
      if (c.blocked === true) copy.blocked = true;
      result.push(copy);
    } else {
      const copy = {
        start: c.start,
        end: c.end,
        text: c.text,
        wholeStart: c.wholeStart,
        wholeEnd: c.wholeEnd,
        afterBut: c.afterBut,
      };
      if (c.blocked === true) copy.blocked = true;
      result.push(copy);
    }
  }
  return result;
}

function trimClause(words) {
  let startIdx = 0;
  let endIdx = words.length - 1;

  const fillerRegex = /^(so|okay|ok|well|alright)[,.]?$/i;
  while (startIdx <= endIdx && fillerRegex.test(words[startIdx].text.trim())) {
    startIdx++;
  }

  const tailPhrases = [
    "from the other ones on this list",
    "than the others on the list",
    "compared to the other ones",
    "on this list",
    "on my list",
  ];

  let trimmedEnd = false;
  for (const phrase of tailPhrases) {
    const phraseWords = phrase.split(/\s+/);
    const len = phraseWords.length;
    if (endIdx - startIdx + 1 >= len) {
      let match = true;
      for (let j = 0; j < len; j++) {
        const w = words[endIdx - len + 1 + j];
        if (normalizeWord(w.text) !== phraseWords[j]) {
          match = false;
          break;
        }
      }
      if (match) {
        endIdx -= len;
        trimmedEnd = true;
        break;
      }
    }
  }

  const remainingCount = endIdx - startIdx + 1;
  if (remainingCount < 3) {
    return {
      start: words[0].start,
      end: words[words.length - 1].end,
      text: words.map((w) => w.text.trim()).join(" "),
      wholeEnd: /[.!?]["')\]]?\s*$/.test(words.map((w) => w.text.trim()).join(" ")),
    };
  }

  const keptWords = words.slice(startIdx, endIdx + 1);
  let text = keptWords.map((w) => w.text.trim()).join(" ");
  if (text.length > 0) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
  }

  if (trimmedEnd) {
    text = text.replace(/[.,!?;:]+$/, "") + ".";
  }

  return {
    start: keptWords[0].start,
    end: keptWords[keptWords.length - 1].end,
    text,
    wholeEnd: trimmedEnd || /[.!?]["')\]]?\s*$/.test(text),
  };
}

function normalizeNoOpen(noOpen) {
  if (!Array.isArray(noOpen)) return [];
  const out = [];
  for (const p of noOpen) {
    if (out.length >= 20) break;
    if (typeof p !== "string") continue;
    const t = plainWords(p.slice(0, 80));
    if (t === "") continue;
    out.push(t);
  }
  return out;
}

/** Lower-case words only: punctuation and extra spaces are gone, so "Honestly, I just..." matches "honestly i just...". */
function plainWords(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9'\s]/g, " ").replace(/\s+/g, " ").trim();
}

function isBlocked(text, phrases) {
  if (phrases.length === 0) return false;
  const norm = plainWords(text);
  return phrases.some((p) => norm === p || norm.startsWith(p + " "));
}

export function clauseLines(lines, noOpen = []) {
  const phrases = normalizeNoOpen(noOpen);
  const sentences = sentenceLines(lines);
  const hasWords = lines.length > 0 && lines.every((l) => l.words && l.words.length > 0);

  const result = [];
  for (const s of sentences) {
    const trimmed = s.text.trim();
    const wholeEnd = /[.!?]["')\]]?\s*$/.test(trimmed);
    const blocked = isBlocked(s.text, phrases);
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
        const first = { start: s.start, end: firstEnd, text: before, wholeStart: true, wholeEnd: false, afterBut: false };
        const second = { start: secondStart, end: s.end, text: after, wholeStart: false, wholeEnd, afterBut: true };
        if (isBlocked(before, phrases)) first.blocked = true;
        if (isBlocked(after, phrases)) second.blocked = true;
        result.push(first);
        result.push(second);
        continue;
      }
    }
    const clause = { start: s.start, end: s.end, text: s.text, wholeStart: true, wholeEnd, afterBut: false };
    if (blocked) clause.blocked = true;
    result.push(clause);
  }

  if (hasWords) {
    return applyWordTimes(result, lines);
  }

  return result;
}

/**
 * Flags a text for risky claim, price mention, leaning back, vague reference, naming the subject, or list reference.
 * @param {string} text
 * @param {string[]} [extraBanned]
 * @returns {{ claim: boolean, price: boolean, leansBack: boolean, vague: boolean, namesSubject: boolean, listRef: boolean, noStart: boolean }}
 */
export function lineFlags(text, extraBanned = []) {
  const healthClaimRegex = /\b(?:germ|germs|germ-causing|germ\s+-causing|bacteria|bacterial|microorganism|microorganisms|micro-organism|micro-organisms|microbe|microbes|virus|viruses|antimicrobial|antibacterial|antiviral|disinfect|disinfects|disinfecting|sanitize|sanitizes|sanitizing|sterilize|sterilizes)\b/i;
  const baseClaim = /\b100\s*%|\b100\s+percent\b|\bcompletely\s+(?:erase|eliminate|remove)[sd]?\b|\b(?:health|allerg|asthma|medical)\w*|\bbest\b|\beradicat(?:e|es|ed|ing)\b|\bcure[sd]?\b|\bkill(?:s|ed|ing)?\s+(?:germs|bacteria|viruses|virus|mold)\b/i.test(text);
  const extraClaim = extraBanned.some((phrase) => {
    if (!phrase || phrase.trim() === "") return false;
    const escaped = phrase.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}\\b`, "i");
    return regex.test(text);
  });
  const claim = baseClaim || healthClaimRegex.test(text) || extraClaim;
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
  const namesSubject = /\b(cat|cats|kitten|litter|odor|odors|odour|smell|smells|smelly|purifier|filter)\b/i.test(text) || lower.includes("purified air") || lower.includes("purrified");
  const listRef =
    lower.includes("on this list") ||
    lower.includes("other ones") ||
    lower.includes("next recommendation") ||
    lower.includes("next one") ||
    lower.includes("next tip") ||
    lower.includes("next product");
  const noStart = /^(?:this|that|these|those|it)\b(?:\s+(?:is|are|was|were|one|ones|will|would|can|could|has|does)|'s)/i.test(text);
  return { claim, price, leansBack, vague, namesSubject, listRef, noStart };
}

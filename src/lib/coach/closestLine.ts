import { sentencesOf, type RuleLine } from "./openingRule";
import { looksLikeVerdict } from "./verdictRule";

export type Part = "Why" | "Proof" | "Ending";

export type Closest = {
  start: number;
  end: number;
  words: string;
  lacks: string;
};

function overlaps(start: number, end: number, pieces: { start: number; end: number }[]): boolean {
  return pieces.some((p) => Math.min(end, p.end) - Math.max(start, p.start) > 0.2);
}

function hasWord(words: string, regex: RegExp): boolean {
  return regex.test(words);
}

export function aboutSomeoneElse(words: string): boolean {
  const firstPersonRegex = /\b(I|I'm|I've|we|we're|we've|my|our|me|us)\b/i;
  if (firstPersonRegex.test(words)) {
    return false;
  }

  const startsWithNamesRegex = /^(?:So|Today|And)?,?\s*[A-Z][a-z]+ and [A-Z][a-z]+/;
  if (startsWithNamesRegex.test(words)) {
    return true;
  }

  const purchasedRegex = /\b(has purchased|have purchased|has bought|have bought)\b/i;
  if (purchasedRegex.test(words)) {
    return true;
  }

  const possessiveRegex = /\b[A-Z][a-z]+(?:'s|’s)\b/g;
  const excludedPossessives = new Set([
    "It's",
    "That's",
    "There's",
    "Here's",
    "He's",
    "She's",
    "What's",
    "Who's",
    "Let's",
  ]);

  let match;
  while ((match = possessiveRegex.exec(words)) !== null) {
    const word = match[0];
    // Normalize curly apostrophe to straight for comparison against excluded list if needed, 
    // but the regex captures the original. The excluded list uses straight.
    // Let's normalize the match for checking against excluded list.
    const normalizedWord = word.replace(/’/g, "'");
    if (!excludedPossessives.has(normalizedWord)) {
      return true;
    }
  }

  return false;
}

export function looksLikeInterviewer(words: string): boolean {
  const normalized = words.replace(/’/g, "'");
  
  const clauses = normalized.split(/[.!?]|,\s*but\s+|,\s*and\s+/i);
  for (const clause of clauses) {
    if (aboutSomeoneElse(clause)) {
      return true;
    }
  }

  const lower = normalized.toLowerCase();
  
  const introRegex = /(?:we're|we are|i'm|i am)\s+(?:here\s+)?(?:in the home of|at the home of)/i;
  if (introRegex.test(lower)) {
    return true;
  }

  if (lower.includes("we're here with") || lower.includes("i'm here with")) {
    return true;
  }

  if (lower.includes("tell us about") || lower.includes("tell me about") || lower.includes("how long have you")) {
    return true;
  }

  return false;
}

export function closestFor(
  part: Part,
  lines: RuleLine[],
  pieces: { start: number; end: number }[],
  given?: Closest
): Closest | null {
  if (given) {
    if (given.end - given.start <= 10 && !overlaps(given.start, given.end, pieces)) {
      if (!looksLikeInterviewer(given.words)) {
        return given;
      }
    }
  }

  const sentences = sentencesOf(lines);
  const candidates = sentences.filter((s) => {
    const trimmed = s.words.trim();
    if (trimmed.endsWith("?")) return false;
    const wordCount = trimmed.split(/\s+/).filter((w) => w.length > 0).length;
    if (wordCount < 3) return false;
    if (s.end - s.start > 10) return false;
    if (overlaps(s.start, s.end, pieces)) return false;
    if (looksLikeInterviewer(s.words)) return false;
    return true;
  });

  let lacks = "";
  let firstChoiceRegex: RegExp | null = null;
  let secondChoiceRegex: RegExp | null = null;
  let isEnding = false;

  if (part === "Why") {
    lacks = "says where or how it is used, not how it works";
    firstChoiceRegex = /\b(use|used|using|plug|put|turn|set)\b/i;
    secondChoiceRegex = /\b(filter|fan|works|box|boxes)\b/i;
  } else if (part === "Proof") {
    lacks = "may not say something that already happened";
    firstChoiceRegex = /\b(smell|smells|odor|odour|stink|stinking|noticed|noticeable|gone|anymore|difference)\b/i;
  } else if (part === "Ending") {
    lacks = "may not be a verdict";
    isEnding = true;
  }

  let best: { start: number; end: number; words: string } | null = null;

  if (isEnding) {
    if (candidates.length > 0) {
      let verdictCandidate: { start: number; end: number; words: string } | null = null;
      for (let i = candidates.length - 1; i >= 0; i--) {
        if (looksLikeVerdict(candidates[i].words)) {
          verdictCandidate = candidates[i];
          break;
        }
      }
      if (verdictCandidate) {
        best = verdictCandidate;
        lacks = "";
      } else {
        best = candidates[candidates.length - 1];
      }
    }
  } else {
    if (firstChoiceRegex) {
      for (const s of candidates) {
        if (hasWord(s.words, firstChoiceRegex)) {
          best = s;
          break;
        }
      }
    }
    if (!best && secondChoiceRegex) {
      for (const s of candidates) {
        if (hasWord(s.words, secondChoiceRegex)) {
          best = s;
          break;
        }
      }
    }
    if (!best && candidates.length > 0) {
      best = candidates[0];
    }
  }

  if (!best) {
    return null;
  }

  return {
    start: best.start,
    end: best.end,
    words: best.words,
    lacks,
  };
}

const partOrder = ["Hook", "Why", "Proof", "Ending"];

function partIndex(label?: string): number {
  if (!label) return -1;
  const idx = partOrder.indexOf(label);
  return idx;
}

export function addPart<T extends { start: number; end: number; words: string; label?: string; closest?: string }>(
  pieces: T[],
  line: Closest,
  part: Part
): T[] {
  const newPiece = {
    start: line.start,
    end: line.end,
    words: line.words,
    label: part,
    ...(line.lacks ? { closest: line.lacks } : {}),
  } as unknown as T;

  const targetIdx = partIndex(part);
  let insertAt = pieces.length;

  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i];
    const pIdx = partIndex(p.label);
    if (pIdx !== -1 && pIdx > targetIdx) {
      insertAt = i;
      break;
    }
  }

  const result = [...pieces];
  result.splice(insertAt, 0, newPiece);
  return result;
}

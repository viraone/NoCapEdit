export type OpeningStart = { kind: "ok" | "midSentence" | "filler"; word: string };

export type TitleAtStart = { kind: "ok" | "none" | "late" | "short"; at: number };

export function holdTitle(
  texts: { id: string; start: number; end: number; text: string }[],
  duration: number
): { id: string; start: number; end: number } | null {
  const nonBlank = texts.filter((t) => t.text.trim().length > 0);
  if (nonBlank.length === 0) {
    return null;
  }

  let best = nonBlank[0];
  for (const t of nonBlank) {
    if (t.start < best.start) {
      best = t;
    }
  }

  return {
    id: best.id,
    start: 0,
    end: Math.max(best.end, Math.min(3, duration)),
  };
}

export function titleAtStart(
  texts: { start: number; end: number; text: string }[],
  duration: number
): TitleAtStart {
  // Ignore texts that are blank after trim()
  const nonBlank = texts.filter((t) => t.text.trim().length > 0);

  if (nonBlank.length === 0) {
    return { kind: "none", at: 0 };
  }

  // Find texts with start <= 0.1
  const startingTexts = nonBlank.filter((t) => t.start <= 0.1);

  if (startingTexts.length === 0) {
    // Find earliest start among all non-blank texts
    let earliestStart = nonBlank[0].start;
    for (const t of nonBlank) {
      if (t.start < earliestStart) {
        earliestStart = t.start;
      }
    }
    return { kind: "late", at: earliestStart };
  }

  // Coverage: starting from those, extend the covered end with any text that starts no later than covered end + 0.1
  // Sort by start to make extension logic easier, though order shouldn't matter
  const sorted = [...nonBlank].sort((a, b) => a.start - b.start);

  let coveredEnd = -Infinity;
  for (const t of startingTexts) {
    if (t.end > coveredEnd) {
      coveredEnd = t.end;
    }
  }

  // Extend coverage
  let changed = true;
  while (changed) {
    changed = false;
    for (const t of sorted) {
      if (t.start <= coveredEnd + 0.1 && t.end > coveredEnd) {
        coveredEnd = t.end;
        changed = true;
      }
    }
  }

  const needed = Math.min(3, duration);
  if (coveredEnd >= needed - 0.05) {
    return { kind: "ok", at: coveredEnd };
  } else {
    return { kind: "short", at: coveredEnd };
  }
}

const FILLER_WORDS = new Set([
  "um", "uh", "er", "erm", "and", "but", "so", "or", "because", "cause", "'cause",
]);

function stripPunctuation(token: string): string {
  // Remove leading and trailing punctuation (non-alphanumeric characters)
  let start = 0;
  let end = token.length;
  while (start < end && !/[\p{L}\p{N}]/u.test(token[start])) {
    start++;
  }
  while (end > start && !/[\p{L}\p{N}]/u.test(token[end - 1])) {
    end--;
  }
  return token.slice(start, end);
}

function hasLetterOrDigit(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(text);
}

function firstWordWithLetterOrDigit(text: string): string | null {
  const tokens = text.split(/\s+/);
  for (const token of tokens) {
    if (hasLetterOrDigit(token)) {
      const stripped = stripPunctuation(token);
      if (stripped.length > 0) {
        return stripped;
      }
    }
  }
  return null;
}

export function openingStart(cues: { start: number; text: string }[]): OpeningStart | null {
  // Find the cue with the smallest start whose text has at least one letter or digit
  let bestCue: { start: number; text: string } | null = null;
  for (const cue of cues) {
    if (hasLetterOrDigit(cue.text)) {
      if (bestCue === null || cue.start < bestCue.start) {
        bestCue = cue;
      }
    }
  }

  if (bestCue === null) {
    return null;
  }

  const word = firstWordWithLetterOrDigit(bestCue.text);
  if (word === null) {
    return null;
  }

  const lowerWord = word.toLowerCase();

  // Filler wins over midSentence
  if (FILLER_WORDS.has(lowerWord)) {
    return { kind: "filler", word };
  }

  // Check midSentence conditions
  const textStartsWithEllipsis =
    bestCue.text.startsWith("...") || bestCue.text.startsWith("\u2026");

  const wordStartsLowercase = /^\p{Ll}/u.test(word);
  const wordHasNoCapital = !/\p{Lu}/u.test(word);
  const anyCueStartsWithCapital = cues.some((cue) => {
    const w = firstWordWithLetterOrDigit(cue.text);
    return w !== null && /^\p{Lu}/u.test(w);
  });

  if (textStartsWithEllipsis || (wordStartsLowercase && wordHasNoCapital && anyCueStartsWithCapital)) {
    return { kind: "midSentence", word };
  }

  return { kind: "ok", word };
}

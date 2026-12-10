export type OpeningStart = { kind: "ok" | "midSentence" | "filler"; word: string };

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

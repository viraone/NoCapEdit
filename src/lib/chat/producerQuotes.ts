function normalizePhrase(phrase: string): string {
  return phrase
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/[^a-z0-9' ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function wordsOf(phrase: string): string[] {
  return normalizePhrase(phrase)
    .split(" ")
    .filter((w) => w.length > 0);
}

export function quotedInAsk(
  askText: string,
): { text: string; before: string }[] {
  const results: { text: string; before: string }[] = [];
  const pattern = /"([^"]*)"|“([^”]*)”/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(askText)) !== null) {
    const raw = match[1] !== undefined ? match[1] : match[2];
    const text = (raw ?? "").trim();
    const before = askText.slice(lastIndex, match.index).toLowerCase();
    lastIndex = match.index + match[0].length;
    if (wordsOf(text).length >= 2) {
      results.push({ text, before });
    }
  }
  return results;
}

function sharedWordCount(modelWords: string[], quoteWords: string[]): number {
  const quoteSet = new Set(quoteWords);
  let count = 0;
  for (const word of modelWords) {
    if (quoteSet.has(word)) {
      count += 1;
    }
  }
  return count;
}

function findBestQuote(
  modelPhrase: string,
  quotes: { text: string; before: string }[],
): { text: string; before: string } | null {
  const modelWords = wordsOf(modelPhrase);
  if (modelWords.length === 0) {
    return null;
  }
  // One shared word ("I", "what") is no proof the model meant this quote: at least two, and half of its words.
  const distinct = new Set(modelWords).size;
  const required = distinct < 2 ? distinct : Math.max(2, Math.ceil(distinct / 2));
  let best: { text: string; before: string } | null = null;
  let bestCount = -1;
  for (const quote of quotes) {
    const quoteWords = wordsOf(quote.text);
    const count = sharedWordCount([...new Set(modelWords)], quoteWords);
    if (count >= required && count > bestCount) {
      best = quote;
      bestCount = count;
    }
  }
  return best;
}

function longestStartRun(
  quoteText: string,
  found: (phrase: string) => boolean,
): string | null {
  const words = quoteText.split(/\s+/).filter((w) => w.length > 0);
  const minLen = words.length < 3 ? words.length : 3;
  for (let len = words.length; len >= minLen; len -= 1) {
    const run = words.slice(0, len).join(" ");
    if (found(run)) {
      return run;
    }
  }
  return null;
}

function longestEndRun(
  quoteText: string,
  found: (phrase: string) => boolean,
): string | null {
  const words = quoteText.split(/\s+/).filter((w) => w.length > 0);
  const minLen = words.length < 3 ? words.length : 3;
  for (let len = words.length; len >= minLen; len -= 1) {
    const run = words.slice(words.length - len).join(" ");
    if (found(run)) {
      return run;
    }
  }
  return null;
}

type Quote = { text: string; before: string };

// Words said at the same place in the video are the best proof of which quote was meant; shared words are the fallback.
function chooseQuote(
  modelPhrase: string,
  quotes: Quote[],
  runOf: (quoteText: string) => string | null,
  overlaps?: (a: string, b: string) => boolean,
): { quote: Quote; run: string | null } | null {
  if (overlaps) {
    for (const quote of quotes) {
      const run = runOf(quote.text);
      if (run !== null && overlaps(modelPhrase, run)) {
        return { quote, run };
      }
    }
  }
  const best = findBestQuote(modelPhrase, quotes);
  return best ? { quote: best, run: runOf(best.text) } : null;
}

function isTrimToWords(entry: unknown): boolean {
  return (
    typeof entry === "object" &&
    entry !== null &&
    (entry as { type?: unknown }).type === "trim_to_words"
  );
}

export function withProducerWords(
  entries: readonly unknown[],
  askText: string,
  found: (phrase: string) => boolean,
  overlaps?: (a: string, b: string) => boolean,
): unknown[] {
  const quotes = quotedInAsk(askText);
  if (quotes.length === 0) {
    return entries.map((entry) => entry);
  }
  return entries.map((entry) => {
    if (!isTrimToWords(entry)) {
      return entry;
    }
    const source = entry as Record<string, unknown>;
    const copy: Record<string, unknown> = { ...source };
    const startOn = copy.start_on;
    const endAfter = copy.end_after;
    let startQuote: { text: string; before: string } | null = null;
    let endQuote: { text: string; before: string } | null = null;
    if (typeof startOn === "string" && startOn.length > 0) {
      const pick = chooseQuote(startOn, quotes, (text) => longestStartRun(text, found), overlaps);
      startQuote = pick ? pick.quote : null;
      if (pick && pick.run !== null) {
        copy.start_on = pick.run;
      }
    }
    if (typeof endAfter === "string" && endAfter.length > 0) {
      const pick = chooseQuote(endAfter, quotes, (text) => longestEndRun(text, found), overlaps);
      endQuote = pick ? pick.quote : null;
      if (pick && pick.run !== null) {
        copy.end_after = pick.run;
      }
    }
    if (
      startQuote !== null &&
      endQuote !== null &&
      startQuote.text === endQuote.text
    ) {
      const before = startQuote.before;
      const askedEnd =
        (before.includes("after") ||
          before.includes("end") ||
          before.includes("finish")) &&
        !before.includes("start") &&
        !before.includes("begin");
      if (askedEnd) {
        delete copy.start_on;
      } else {
        delete copy.end_after;
      }
    }
    return copy;
  });
}

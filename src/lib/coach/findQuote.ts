export type SourceWord = { text: string; start: number; end: number };

function tokenize(text: string): string[] {
  const lower = text.toLowerCase();
  const pieces = lower.split(/\s+/);
  const tokens: string[] = [];
  for (const piece of pieces) {
    let cleaned = "";
    for (const ch of piece) {
      if ((ch >= "a" && ch <= "z") || (ch >= "0" && ch <= "9")) {
        cleaned += ch;
      }
    }
    if (cleaned.length > 0) {
      tokens.push(cleaned);
    }
  }
  return tokens;
}

function nearMatch(a: string, b: string): boolean {
  if (a.length < 6 || b.length < 6) return false;
  const lenDiff = Math.abs(a.length - b.length);
  if (lenDiff > 1) return false;
  if (lenDiff === 0) {
    let diffs = 0;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) {
        diffs++;
        if (diffs > 1) return false;
      }
    }
    return diffs <= 1;
  }
  const longer = a.length > b.length ? a : b;
  const shorter = a.length > b.length ? b : a;
  let i = 0;
  let j = 0;
  let skipped = false;
  while (i < longer.length && j < shorter.length) {
    if (longer[i] === shorter[j]) {
      i++;
      j++;
    } else if (!skipped) {
      skipped = true;
      i++;
    } else {
      return false;
    }
  }
  return true;
}

export function quotesIn(message: string): string[] {
  const results: string[] = [];
  let i = 0;
  while (i < message.length) {
    const ch = message[i];
    if (ch === '"' || ch === "\u201c") {
      const open = ch;
      const close = open === '"' ? '"' : "\u201d";
      const start = i + 1;
      const end = message.indexOf(close, start);
      if (end === -1) {
        i++;
        continue;
      }
      const inner = message.slice(start, end).trim();
      const tokens = tokenize(inner);
      if (tokens.length >= 3) {
        results.push(inner);
      }
      i = end + 1;
    } else {
      i++;
    }
  }
  return results;
}

export function findQuote(
  words: SourceWord[],
  quote: string
): { first: number; last: number } | null {
  const quoteTokens = tokenize(quote);
  if (quoteTokens.length < 3) return null;

  const wordTokens: (string | null)[] = words.map(w => {
    const t = tokenize(w.text);
    return t.length > 0 ? t[0] : null;
  });

  const n = words.length;
  const m = quoteTokens.length;

  let bestExact: { first: number; last: number } | null = null;
  let bestNear: { first: number; last: number } | null = null;

  for (let i = 0; i <= n - m; i++) {
    if (wordTokens[i] === null) continue; // a run never starts on a skipped word
    let allExact = true;
    let allMatch = true;
    let j = i;
    let k = 0;
    while (k < m && j < n) {
      const wt = wordTokens[j];
      if (wt === null) {
        j++;
        continue;
      }
      const qt = quoteTokens[k];
      if (wt === qt) {
        k++;
        j++;
      } else if (nearMatch(wt, qt)) {
        allExact = false;
        k++;
        j++;
      } else {
        allMatch = false;
        break;
      }
    }
    if (allMatch && k === m) {
      const result = { first: i, last: j - 1 };
      if (allExact) {
        if (!bestExact) bestExact = result;
      } else {
        if (!bestNear) bestNear = result;
      }
    }
  }

  return bestExact ?? bestNear;
}

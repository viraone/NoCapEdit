export function fixAlreadyOnScreen(
  project: { overlays: Array<{ kind: string; text?: string; start: number; end: number }> },
  fix: string
): boolean {
  const quotedParts = extractQuotedParts(fix);
  if (quotedParts.length === 0) return false;

  const outside = removeQuotedParts(fix);
  const outsideLower = outside.toLowerCase();

  // 1. Mentions on-screen words
  const onScreenWords = ["text", "banner", "title", "headline", "words", "hook line"];
  if (!onScreenWords.some((w) => containsWord(outsideLower, w, true))) return false;

  // 2. Has a verb
  const verbs = ["change", "replace", "set", "update", "add", "put", "show", "display"];
  if (!verbs.some((v) => containsWord(outsideLower, v, false))) return false;

  // 3. No look/timing change words
  const lookTimingWords = [
    "bigger", "larger", "smaller", "move", "color", "colour", "bold", "font", "style",
    "top", "bottom", "middle", "center", "centre", "longer", "shorter", "until",
  ];
  if (lookTimingWords.some((w) => containsWord(outsideLower, w, false))) return false;

  // 4. Use last quoted part as wanted words
  const wanted = quotedParts[quotedParts.length - 1];
  const wantedNorm = normalize(wanted);
  if (!wantedNorm) return false;

  // 5. Find time T
  const T = findFirstTime(outside);

  // 6. Check overlays
  return project.overlays.some((o) => {
    if (o.kind !== "text") return false;
    if (!o.text) return false;
    const overlayNorm = normalize(o.text);
    if (overlayNorm !== wantedNorm) return false;
    return o.start <= T + 0.3 && o.end > T;
  });
}

function extractQuotedParts(s: string): string[] {
  const parts: string[] = [];
  const quotePairs: [string, string][] = [
    ["'", "'"],
    ['"', '"'],
    ["‘", "’"],
    ["“", "”"],
  ];

  let i = 0;
  while (i < s.length) {
    let matched = false;
    for (const [open, close] of quotePairs) {
      if (s[i] === open && isQuoteStart(s, i)) {
        const end = findQuoteEnd(s, i + 1, close);
        if (end !== -1) {
          parts.push(s.slice(i + 1, end));
          i = end + 1;
          matched = true;
          break;
        }
      }
    }
    if (!matched) i++;
  }
  return parts;
}

function isQuoteStart(s: string, i: number): boolean {
  if (i === 0) return true;
  const prev = s[i - 1];
  return prev === " " || prev === ":" || prev === "(";
}

function findQuoteEnd(s: string, start: number, close: string): number {
  for (let j = start; j < s.length; j++) {
    if (s[j] === close && isQuoteEnd(s, j)) {
      return j;
    }
  }
  return -1;
}

function isQuoteEnd(s: string, i: number): boolean {
  if (i === s.length - 1) return true;
  const next = s[i + 1];
  return next === " " || next === "." || next === "," || next === ";" || next === ":" || next === "!" || next === "?" || next === ")";
}

function removeQuotedParts(s: string): string {
  const quotePairs: [string, string][] = [
    ["'", "'"],
    ['"', '"'],
    ["‘", "’"],
    ["“", "”"],
  ];

  let result = "";
  let i = 0;
  while (i < s.length) {
    let matched = false;
    for (const [open, close] of quotePairs) {
      if (s[i] === open && isQuoteStart(s, i)) {
        const end = findQuoteEnd(s, i + 1, close);
        if (end !== -1) {
          i = end + 1;
          matched = true;
          break;
        }
      }
    }
    if (!matched) {
      result += s[i];
      i++;
    }
  }
  return result;
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[^a-z0-9 ]/g, "")
    .trim();
}

function containsWord(haystack: string, needle: string, allowPlural: boolean): boolean {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = allowPlural ? `\\b${escaped}s?\\b` : `\\b${escaped}\\b`;
  return new RegExp(pattern).test(haystack);
}

function findFirstTime(s: string): number {
  const match = s.match(/(\d+):(\d{2}(?:\.\d+)?)/);
  if (!match) return 0;
  const minutes = parseInt(match[1], 10);
  const seconds = parseFloat(match[2]);
  return minutes * 60 + seconds;
}

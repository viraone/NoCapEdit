// Finds clock times written as "1" ".47" or "1.47" in caption tokens and says how to rewrite them as "1:47".

import type { TokenEdit } from "@/lib/captions/fixEverywhere";

export const NOT_A_TIME_AFTER: readonly string[] = [
  "ppm",
  "ppb",
  "percent",
  "%",
  "degrees",
  "dollars",
  "cents",
  "bucks",
  "x",
  "times",
  "mg",
  "ml",
  "kg",
  "g",
  "lbs",
  "pounds",
  "ounces",
  "oz",
  "inches",
  "feet",
  "miles",
  "volts",
  "watts",
  "amps",
  "million",
  "billion",
  "thousand",
  "stars",
];

const FORM_A_FIRST = /^([^\p{L}\p{N}$]*)(\d{1,2})$/u;
const FORM_A_SECOND = /^\.([0-5]\d)([^\p{L}\p{N}]*)$/u;
const FORM_B = /^([^\p{L}\p{N}$]*)(\d{1,2})\.([0-5]\d)([^\p{L}\p{N}]*)$/u;

function isUnitAfter(tokens: string[], index: number): boolean {
  if (index >= tokens.length) {
    return false;
  }
  const cleaned = tokens[index]
    .toLowerCase()
    .replace(/[^\p{L}%]/gu, "");
  return NOT_A_TIME_AFTER.includes(cleaned);
}

export function clockEdits(tokens: string[]): TokenEdit[] {
  const edits: TokenEdit[] = [];
  let i = 0;
  while (i < tokens.length) {
    let matched = false;

    if (i + 1 < tokens.length) {
      const first = tokens[i].match(FORM_A_FIRST);
      const second = tokens[i + 1].match(FORM_A_SECOND);
      if (first && second) {
        const lead = first[1];
        const minutes = first[2];
        const seconds = second[1];
        const trail = second[2];
        if (!trail.includes("%") && !isUnitAfter(tokens, i + 2)) {
          edits.push({
            at: i,
            count: 2,
            put: [lead + minutes + ":" + seconds + trail],
          });
          i += 2;
          matched = true;
        }
      }
    }

    if (!matched) {
      const b = tokens[i].match(FORM_B);
      if (b) {
        const lead = b[1];
        const minutes = b[2];
        const seconds = b[3];
        const trail = b[4];
        if (!trail.includes("%") && !isUnitAfter(tokens, i + 1)) {
          edits.push({
            at: i,
            count: 1,
            put: [lead + minutes + ":" + seconds + trail],
          });
          i += 1;
          matched = true;
        }
      }
    }

    if (!matched) {
      i++;
    }
  }
  return edits;
}

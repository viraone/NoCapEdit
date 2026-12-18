export const KEY_WORD_SCALE = 1.3;

export function bareWord(token: string): string {
  return token
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, "")
    .replace(/^'+|'+$/g, "");
}

export function keyWordIndex(
  tokens: string[],
  keyWord: { text: string; index: number } | null | undefined,
): number {
  if (!keyWord) return -1;
  const target = bareWord(keyWord.text);
  if (!target) return -1;
  if (tokens[keyWord.index] && bareWord(tokens[keyWord.index]) === target) {
    return keyWord.index;
  }
  for (let i = 0; i < tokens.length; i++) {
    if (bareWord(tokens[i]) === target) return i;
  }
  return -1;
}

function stripPunctuation(token: string): string {
  return token
    .replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, "")
    .replace(/^'+|'+$/g, "");
}

export function keyWordAfterEdit(
  before: string,
  after: string,
  keyWord: { text: string; index: number } | null | undefined,
): { text: string; index: number } | null {
  const a = before.split(/\s+/).filter((t) => t.length > 0);
  const b = after.split(/\s+/).filter((t) => t.length > 0);
  const i = keyWordIndex(a, keyWord);
  if (i < 0) return keyWord ?? null;
  if (b[i] && bareWord(b[i]) === bareWord(keyWord!.text)) {
    return { text: stripPunctuation(b[i]), index: i };
  }
  const found = keyWordIndex(b, keyWord);
  if (found >= 0) return { text: keyWord!.text, index: found };
  if (a.length === b.length) {
    return { text: stripPunctuation(b[i]), index: i };
  }
  return null;
}

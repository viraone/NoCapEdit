export const MAX_CAPTIONS = 300;

const FILLER_WORDS = new Set([
  "the", "a", "an", "and", "or", "but", "so", "i", "it", "we", "he", "she",
  "they", "you", "this", "that", "is", "are", "was", "in", "on", "of", "to",
  "for", "at", "my", "me", "be", "do", "not", "no", "if", "as",
]);

function bareForm(word) {
  return word
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
}

function stripPunctuation(token) {
  return token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
}

export function keyWordsRequest(texts) {
  const system =
    "For each numbered caption pick the ONE word a viewer should notice most " +
    "(a number, a name, a strong or surprising word), never a filler word, " +
    "copied exactly from that caption; skip captions with no such word; " +
    'reply with JSON only, like {"1":"word","3":"word"}.';
  const user = texts
    .slice(0, MAX_CAPTIONS)
    .map((text, i) => `${i + 1}. ${String(text).slice(0, 200).replace(/\n/g, " ")}`)
    .join("\n");
  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

export function readKeyWords(reply, texts) {
  const out = new Array(texts.length).fill(null);
  if (typeof reply !== "string") return out;

  let start = reply.indexOf("{");
  let end = reply.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) return out;

  let parsed;
  try {
    parsed = JSON.parse(reply.slice(start, end + 1));
  } catch {
    return out;
  }

  if (!parsed || typeof parsed !== "object") return out;

  for (const key of Object.keys(parsed)) {
    const n = parseInt(key, 10);
    if (isNaN(n) || n < 1 || n > texts.length) continue;

    const word = parsed[key];
    if (typeof word !== "string") continue;

    const trimmedWord = word.trim();
    if (!trimmedWord || /\s/.test(trimmedWord)) continue;

    const bareWord = bareForm(trimmedWord);
    if (!bareWord || FILLER_WORDS.has(bareWord)) continue;

    const text = texts[n - 1];
    const tokens = text.split(/\s+/);
    let found = false;

    for (const [at, token] of tokens.filter(Boolean).entries()) {
      const bareToken = bareForm(token);
      if (bareToken === bareWord) {
        const cleanToken = stripPunctuation(token);
        out[n - 1] = { text: cleanToken, index: at };
        found = true;
        break;
      }
    }

    if (!found) {
      out[n - 1] = null;
    }
  }

  return out;
}

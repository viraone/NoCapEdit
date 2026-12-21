/** A promise ("you'll notice...") is never Proof. The desktop app's picker has a copy (isPromise in desktop/lib/storyFind.mjs); promiseRule.test.ts checks the two agree. */
const PROMISE_RE = /\b(?:you(?:'ll| will| should| would| are going to|'re going to|'re gonna| can expect)|it(?:'ll| will| should| is going to|'s going to|'s gonna))\b|\bshould (?:notice|see|smell)\b/i;

export function isPromiseText(words: string): boolean {
  return PROMISE_RE.test(words);
}

// @ts-check
// Instagram's caption keyboard capitalises a lowercase letter that starts a sentence, so a link on its own
// line arrived as "Https://…" and nothing was shared. The word is typed behind a stand-in letter, which is
// removed only after the whole word: removed sooner, the keyboard capitalised the real letter anyway
// (tried on the emulator 2026-12-05). And a retry has to empty the box wherever the cursor landed.

const LEFT = 21;
const RIGHT = 22;
const BACKSPACE = 67;
const FORWARD_DELETE = 112;
const AT_ONCE = 200;

/** @typedef {{ text: string } | { keys: number[] }} Step */

/** How to type one line (no line breaks) so that no letter gets capitalised. @param {string} line @returns {Step[]} */
export function guardedSteps(line) {
  /** @type {Step[]} */
  const steps = [];
  let from = 0;
  // The first letter of the line, and of each sentence inside it, when it is a lowercase one.
  for (const start of line.matchAll(/(?:^\s*|[.!?]\s+)(?=[a-z])/g)) {
    const at = start.index + start[0].length;
    const word = line.slice(at).split(/\s/, 1)[0];
    if (at > from) steps.push({ text: line.slice(from, at) });
    steps.push({ text: `x${word}` }, { keys: [...Array(word.length).fill(LEFT), BACKSPACE, ...Array(word.length).fill(RIGHT)] });
    from = at + word.length;
  }
  if (from < line.length) steps.push({ text: line.slice(from) });
  return steps;
}

/** Key presses that empty a field holding `length` characters, with the cursor anywhere in it. @param {number} length @returns {number[][]} */
export function clearingKeys(length) {
  /** @type {number[][]} */
  const rounds = [];
  for (const key of [BACKSPACE, FORWARD_DELETE]) {
    for (let left = length + 4; left > 0; left -= AT_ONCE) rounds.push(Array(Math.min(left, AT_ONCE)).fill(key));
  }
  return rounds;
}

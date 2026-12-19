const KNOWN_IDS = ["interviewer", "opening", "long", "health", "proof", "works", "ending"];

const NOTES = {
  interviewer: "You may use lines spoken by the interviewer, including their introduction.",
  opening: "The Opening does not have to name the product or say it works.",
  long: "Pieces may be longer than 10 seconds.",
  health: "Lines that mention health words may be used.",
  proof: "Proof does not have to state a result.",
  works: "How it works may use any line.",
  ending: "The Ending does not have to give a verdict.",
};

/**
 * Returns the known ids found in value, no duplicates. Anything else, or a non-array, returns [].
 * @param {unknown} value
 * @returns {string[]}
 */
export function offIds(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const out = [];
  for (const item of value) {
    if (KNOWN_IDS.includes(item) && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

/**
 * Returns the note text for the given ids, or "" when empty.
 * @param {string[]} ids
 * @returns {string}
 */
export function rulesOffNote(ids) {
  if (!ids || ids.length === 0) return "";
  let note = "\n\nThe creator has switched OFF these rules. This overrides any instruction above about them:";
  for (const id of ids) {
    const text = NOTES[id];
    if (text) {
      note += `\n- ${text}`;
    }
  }
  return note;
}

/**
 * Returns a new array where the first message with role "system" has rulesOffNote(ids) appended to its content.
 * Unchanged when ids is empty; input not mutated.
 * @param {any[]} messages
 * @param {string[]} ids
 * @returns {any[]}
 */
export function withRulesOff(messages, ids) {
  if (!ids || ids.length === 0) return messages;
  const note = rulesOffNote(ids);
  if (!note) return messages;
  let found = false;
  return messages.map((msg) => {
    if (!found && msg.role === "system") {
      found = true;
      return { ...msg, content: msg.content + note };
    }
    return msg;
  });
}

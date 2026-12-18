/**
 * @typedef {Object} Piece
 * @property {string} [label]
 */

/**
 * @typedef {Object} MissingPart
 * @property {string} name
 * @property {string} reason
 */

/**
 * @typedef {Object} StoryMissingArgs
 * @property {Piece[]} pieces
 * @property {Record<string, any>|null|undefined} found
 * @property {Record<string, any>|null|undefined} fill
 * @property {boolean} askFailed
 */

/**
 * Determines which story parts are missing from the final cut.
 *
 * @param {StoryMissingArgs} args
 * @returns {MissingPart[]}
 */
export function storyMissing({ pieces, found, fill, askFailed }) {
  const parts = ["Why", "Proof", "Ending"];
  const missing = [];

  for (const name of parts) {
    const hasLabel = pieces.some((p) => p.label === name);
    if (hasLabel) {
      continue;
    }

    let reason;
    if (found?.[name] || fill?.[name]) {
      if (name === "Ending" && pieces.some((p) => p.label === "Proof")) {
        reason = "proofLast";
      } else {
        reason = "noRoom";
      }
    } else if (askFailed) {
      reason = "noModel";
    } else {
      reason = "none";
    }

    missing.push({ name, reason });
  }

  return missing;
}

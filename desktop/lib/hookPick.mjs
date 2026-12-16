import { lineFlags } from "./cutPieces.mjs";

/**
 * @typedef {{ start: number, end: number, words: string, label?: string }} Piece
 * @typedef {{ n: number, start: number, end: number, text: string, allowed: boolean, canOpen: boolean }} Marked
 */

/**
 * Builds the system and user messages for asking the model which piece is the hook.
 * @param {Piece[]} pieces
 * @param {string} about
 * @returns {{ role: string, content: string }[]}
 */
export function hookMessages(pieces, about) {
  const system = `You choose the opening hook of a short TikTok that is cut from a longer video. You get the kept pieces in time order. Choose the ONE piece, other than piece 1, that works best as the very first thing a viewer hears: a piece where the speaker states the result or makes the promise in their own words (for example that the smell was gone, or that they were surprised by the results), clear to someone who has seen nothing else. A sentence that names the product and says it works is the best choice, even if the speaker is only talking. A piece that only describes parts, steps or settings is not a hook. If no piece qualifies, answer 0. Reply ONLY JSON {"hook": N} where N is the piece number or 0.`;

  const aboutLine = about && about.trim() !== "" ? `About the video: ${about}\n` : "";
  const pieceLines = pieces.map((p, i) => `${i + 1}. (${Math.round(p.end - p.start)} s) ${p.words}`).join("\n");
  const user = aboutLine + pieceLines + "\nWhich piece is the hook?";

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

/**
 * Parses the model reply to find the hook piece number.
 * @param {string | undefined} content
 * @param {number} count
 * @returns {number}
 */
export function parseHookReply(content, count) {
  if (!content || typeof content !== "string") return 0;
  const match = content.match(/\{[^{}]*\}/);
  if (!match) return 0;
  try {
    const obj = JSON.parse(match[0]);
    let n = obj.hook;
    if (typeof n === "string") {
      n = Number(n);
    }
    if (typeof n !== "number" || !Number.isInteger(n)) return 0;
    if (n >= 2 && n <= count) return n;
    return 0;
  } catch {
    return 0;
  }
}

/**
 * Applies the hook label to the chosen piece if valid.
 * @param {{ pieces: Piece[], checks?: { id: string, label?: string, state?: string, note?: string }[] }} pick
 * @param {number} n
 * @param {Marked[] | undefined | null} marked
 * @returns {{ pieces: Piece[], checks?: { id: string, label?: string, state?: string, note?: string }[] }}
 */
export function applyHook(pick, n, marked) {
  const pieces = pick.pieces;
  if (!Array.isArray(pieces) || pieces.length === 0) return pick;

  // Check basic constraints on n
  if (!Number.isInteger(n) || n < 2 || n > pieces.length) return pick;

  const piece = pieces[n - 1];
  // Check duration
  if (piece.end - piece.start > 10) return pick;

  // Check marked clauses
  if (!Array.isArray(marked) || marked.length === 0) return pick;

  // Find closest marked clause by start time
  let closest = null;
  let minDist = Infinity;
  for (const m of marked) {
    const dist = Math.abs(m.start - piece.start);
    if (dist < minDist) {
      minDist = dist;
      closest = m;
    }
  }

  if (!closest || minDist > 0.3) return pick;
  if (!closest.allowed || !closest.canOpen) return pick;

  // Apply changes
  const newPieces = pieces.map((p) => ({ ...p }));
  newPieces[n - 1].label = "Hook";

  // Handle "Why" label on the first piece
  const firstPiece = newPieces[0];
  if (newPieces.some((p, i) => i > 0 && p.label === "Why")) {
    delete firstPiece.label;
  } else {
    firstPiece.label = "Why";
  }

  // Recompute the "opening" check for the hook's first clause
  const f = lineFlags(closest.text);
  const label = "The opening makes sense on its own";
  let openingCheck;
  if (!f.namesSubject) {
    openingCheck = { id: "opening", label, state: "fail", note: "It does not say what it is about" };
  } else if (f.vague) {
    const w = closest.text.trim().split(/\s+/)[0].toLowerCase();
    openingCheck = { id: "opening", label, state: "check", note: `Starts with "${w}"` };
  } else {
    openingCheck = { id: "opening", label, state: "pass", note: "" };
  }

  const checks = Array.isArray(pick.checks)
    ? pick.checks.map((c) => (c && c.id === "opening" ? openingCheck : c))
    : pick.checks;

  return { ...pick, pieces: newPieces, checks };
}

/**
 * Finds the marked clause that sets up the hook piece.
 * @param {{ pieces: Piece[], checks?: { id: string, label?: string, state?: string, note?: string }[] }} pick
 * @param {number} n - 1-based hook piece number
 * @param {Marked[] | undefined | null} marked
 * @returns {Marked | null}
 */
export function findSetup(pick, n, marked) {
  const pieces = pick.pieces;
  if (!Array.isArray(pieces) || pieces.length === 0) return null;
  if (!Number.isInteger(n) || n < 1 || n > pieces.length) return null;
  if (!Array.isArray(marked) || marked.length === 0) return null;

  const piece = pieces[n - 1];
  let best = null;
  let bestEnd = -Infinity;

  for (const m of marked) {
    if (m.end <= piece.start + 0.05 && piece.start - m.end <= 0.6) {
      if (m.end > bestEnd) {
        bestEnd = m.end;
        best = m;
      }
    }
  }

  if (!best) return null;
  if (!best.allowed || !best.canOpen) return null;
  if (best.end - best.start > 6) return null;
  if (piece.end - best.start > 10) return null;

  for (let i = 0; i < pieces.length; i++) {
    if (i === n - 1) continue;
    const p = pieces[i];
    if (p.start < best.end && p.end > best.start) return null;
  }

  return best;
}

/**
 * Builds the system and user messages for asking the model whether A sets up B.
 * @param {string} setup
 * @param {string} hook
 * @returns {{ role: string, content: string }[]}
 */
export function setupMessages(setup, hook) {
  const system = `You decide whether line A is the setup of line B in a short TikTok: A says what the speaker did or where they put the product, so that B (the result) is clearer and stronger when A comes first. Answer false when A is about something else, only lists parts or specs, or B already stands completely on its own. Reply ONLY JSON {"setup": true} or {"setup": false}.`;
  const user = `A: ${setup}\nB: ${hook}\nDoes A set up B?`;
  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

/**
 * Parses the model reply to determine if A sets up B.
 * @param {string | undefined} content
 * @returns {boolean}
 */
export function parseSetupReply(content) {
  if (!content || typeof content !== "string") return false;
  const match = content.match(/\{[^{}]*\}/);
  if (!match) return false;
  try {
    const obj = JSON.parse(match[0]);
    const s = obj.setup;
    if (s === true || s === "true") return true;
    return false;
  } catch {
    return false;
  }
}

/**
 * Extends the hook piece to include the setup clause.
 * @param {{ pieces: Piece[], checks?: { id: string, label?: string, state?: string, note?: string }[] }} pick
 * @param {number} n - 1-based hook piece number
 * @param {Marked | null | undefined} setup
 * @returns {{ pieces: Piece[], checks?: { id: string, label?: string, state?: string, note?: string }[] }}
 */
export function extendHook(pick, n, setup) {
  if (!setup) return pick;
  const pieces = pick.pieces;
  if (!Array.isArray(pieces) || pieces.length === 0) return pick;
  if (!Number.isInteger(n) || n < 1 || n > pieces.length) return pick;

  const newPieces = pieces.map((p, i) => {
    if (i === n - 1) {
      return { ...p, start: setup.start, words: `${setup.text.trim()} ${p.words}` };
    }
    return { ...p };
  });

  return { ...pick, pieces: newPieces };
}

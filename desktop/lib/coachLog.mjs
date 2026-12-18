/**
 * @typedef {object} Piece
 * @property {number} start
 * @property {number} end
 * @property {string} [label]
 * @property {string} [words]
 */

/**
 * @typedef {object} Pick
 * @property {Piece[]} pieces
 */

/**
 * @typedef {object} Result
 * @property {Piece[]} [pieces]
 * @property {{ name: string, reason: string }[]} [missing]
 * @property {string} [why]
 */

/**
 * @typedef {object} CoachEntryInput
 * @property {number} at
 * @property {number} pictures
 * @property {number} min
 * @property {number} max
 * @property {number} lines
 * @property {string[]} notes
 * @property {Pick | undefined} first
 * @property {Result} result
 */

/**
 * Collapse any run of whitespace (including newlines) into a single space so a value can never
 * start a new line.
 * @param {string} s
 * @returns {string}
 */
const oneLine = (s) => String(s).replace(/\s+/g, " ");

/**
 * Format a local-time timestamp as YYYY-MM-DD HH:MM:SS (whole seconds, rounded down).
 * @param {number} ms
 * @returns {string}
 */
const stamp = (ms) => {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

/**
 * Format a piece line: "  <length>s at <start>s <label or -> <words cut to 90 characters>"
 * @param {Piece} piece
 * @returns {string}
 */
const formatPiece = (piece) => {
  const length = Math.round(piece.end - piece.start);
  const start = Math.round(piece.start);
  const label = piece.label ? oneLine(piece.label) : "-";
  const words = piece.words ? oneLine(piece.words).slice(0, 90) : "";
  return `  ${length}s at ${start}s ${label} ${words}`.trimEnd();
};

/**
 * Format the pieces of a pick or result.
 * @param {Pick | undefined} pick
 * @returns {string[]}
 */
const formatPieces = (pick) => {
  if (!pick || !pick.pieces || pick.pieces.length === 0) {
    return [];
  }
  return pick.pieces.map(formatPiece);
};

/**
 * Format a missing list.
 * @param {{ name: string, reason: string }[]} missing
 * @returns {string}
 */
const formatMissing = (missing) => {
  if (!missing || missing.length === 0) {
    return "missing: nothing";
  }
  const parts = missing.map((m) => `${oneLine(m.name)}:${oneLine(m.reason)}`);
  return `missing: ${parts.join(", ")}`;
};

/**
 * Build one coach log entry text block ending in "\n".
 * @param {CoachEntryInput} input
 * @returns {string}
 */
export function coachEntry({ at, pictures, min, max, lines, notes, first, result }) {
  const out = [];
  const picText = pictures === 0 ? "none" : String(pictures);
  out.push(`=== ${stamp(at)} pick: ${lines} lines, ${min}-${max} s, picture notes: ${picText} ===`);

  if (first && first.pieces && first.pieces.length > 0) {
    out.push("first pick:");
    out.push(...formatPieces(first));
  } else {
    out.push("first pick: none");
  }

  if (notes && notes.length > 0) {
    for (const note of notes) {
      out.push(`- ${oneLine(note)}`);
    }
  }

  if (result && !result.pieces) {
    out.push(`failed: ${oneLine(result.why)}`);
  } else {
    out.push("result:");
    if (result && result.pieces && result.pieces.length > 0) {
      out.push(...formatPieces(result));
    }
    if (result && result.missing) {
      out.push(formatMissing(result.missing));
    }
  }

  return out.join("\n") + "\n";
}

/**
 * Append an entry to a log file, creating its folder if needed. If the file would be larger than
 * maxBytes, keep only the newest half of the old text, starting at the next "=== " line. It never
 * throws.
 * @param {string} file
 * @param {string} entry
 * @param {number} [maxBytes]
 * @returns {Promise<void>}
 */
export async function appendCoachLog(file, entry, maxBytes = 500000) {
  try {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const dir = path.dirname(file);
    await fs.mkdir(dir, { recursive: true });

    let existing = "";
    try {
      existing = await fs.readFile(file, "utf8");
    } catch {
      existing = "";
    }

    const combined = existing + entry;
    if (combined.length <= maxBytes) {
      await fs.writeFile(file, combined, "utf8");
      return;
    }

    const half = Math.floor(existing.length / 2);
    const marker = "=== ";
    let cut = half;
    let idx = existing.indexOf(marker, cut);
    if (idx === -1) {
      idx = existing.indexOf(marker);
    }
    if (idx === -1) {
      await fs.writeFile(file, entry, "utf8");
      return;
    }
    const trimmed = existing.slice(idx) + entry;
    await fs.writeFile(file, trimmed, "utf8");
  } catch {
    // never throws
  }
}

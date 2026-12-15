import { sceneFor } from "./pickPieces.mjs";

/**
 * @typedef {{ n: number, start: number, end: number, text: string, allowed: boolean, canOpen: boolean }} Line
 * @typedef {{ time: number, shows: string, tags: string[] }} Scene
 * @typedef {{ start: number, end: number }} Piece
 * @typedef {{ id: "opens" | "filter", note: string }} Gap
 */

const LONGEST = 10; // seconds, a piece must stay under this

/**
 * @param {Line} line
 * @param {Scene[]} scenes
 * @returns {string[]}
 */
function tagsOfLine(line, scenes) {
  const scene = sceneFor(scenes, line.start, line.end);
  return scene ? scene.tags : [];
}

/**
 * @param {Piece} piece
 * @param {Line[]} lines
 * @param {Scene[]} scenes
 * @returns {string[]}
 */
function tagsOfPiece(piece, lines, scenes) {
  const tags = new Set();
  for (const line of lines) {
    if (line.start < piece.end && line.end > piece.start) {
      for (const t of tagsOfLine(line, scenes)) tags.add(t);
    }
  }
  return Array.from(tags);
}

/**
 * @param {number} t
 * @returns {string}
 */
function clock(t) {
  const total = Math.floor(t);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * @param {Piece[]} pieces
 * @param {Line[]} lines
 * @param {Scene[]} scenes
 * @returns {Gap[]}
 */
export function storyGaps(pieces, lines, scenes) {
  if (!Array.isArray(pieces) || pieces.length === 0) return [];
  if (!Array.isArray(lines) || lines.length === 0) return [];
  if (!Array.isArray(scenes) || scenes.length === 0) return [];

  const gaps = [];

  // "opens" gap
  const first = pieces.reduce((a, b) => (a.start <= b.start ? a : b));
  const firstTags = tagsOfPiece(first, lines, scenes);
  const hasProductOrProblem = firstTags.includes("product_in_use") || firstTags.includes("problem");
  const candidateLines = lines
    .filter((l) => {
      if (!l.canOpen || !l.allowed) return false;
      if (l.end - l.start > LONGEST) return false;
      const t = tagsOfLine(l, scenes);
      return t.includes("product_in_use") || t.includes("problem");
    })
    .sort((a, b) => a.start - b.start);

  if (!hasProductOrProblem && candidateLines.length > 0) {
    const nums = candidateLines.slice(0, 6).map((l) => l.n).join(", ");
    gaps.push({
      id: "opens",
      note: `The first piece (at ${clock(first.start)}) does not show the product being handled. Start on one of these lines instead and keep only lines after it: ${nums}. The opening line must still name the subject and make sense to someone who has seen nothing else.`,
    });
  }

  // "filter" gap
  const anyPieceHasFilter = pieces.some((p) => tagsOfPiece(p, lines, scenes).includes("filter"));
  const filterLines = lines
    .filter((l) => {
      if (!l.allowed) return false;
      if (l.end - l.start > LONGEST) return false;
      const t = tagsOfLine(l, scenes);
      return t.includes("filter");
    })
    .sort((a, b) => a.start - b.start);

  if (!anyPieceHasFilter && filterLines.length > 0) {
    const nums = filterLines.slice(0, 6).map((l) => l.n).join(", ");
    gaps.push({
      id: "filter",
      note: `No piece shows the filter. Keep one of these lines: ${nums}.`,
    });
  }

  return gaps;
}

/**
 * @param {Piece[]} pieces
 * @param {Line[]} lines
 * @returns {string}
 */
export function pieceNumbers(pieces, lines) {
  if (!Array.isArray(pieces) || pieces.length === 0) return "";
  if (!Array.isArray(lines) || lines.length === 0) return "";

  const sortedPieces = [...pieces].sort((a, b) => a.start - b.start);
  const parts = [];
  for (const piece of sortedPieces) {
    const overlapping = lines.filter(
      (l) => l.start < piece.end && l.end > piece.start
    );
    if (overlapping.length === 0) continue;
    const nums = overlapping.map((l) => l.n);
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    parts.push(min === max ? String(min) : `${min}-${max}`);
  }
  return parts.join(" | ");
}

/**
 * @param {{ role: string, content: string }[]} messages
 * @param {Gap[]} gaps
 * @param {Piece[]} [pieces]
 * @param {Line[]} [lines]
 * @returns {{ role: string, content: string }[]}
 */
export function againMessages(messages, gaps, pieces, lines) {
  const result = messages.map((m) => ({ ...m }));
  let lastUserIdx = -1;
  for (let i = result.length - 1; i >= 0; i--) {
    if (result[i].role === "user" && typeof result[i].content === "string") {
      lastUserIdx = i;
      break;
    }
  }
  if (lastUserIdx !== -1) {
    const nums = pieceNumbers(pieces, lines);
    const suffix =
      "\n\nYour first pick had these problems:\n- " +
      gaps.map((g) => g.note).join("\n- ") +
      (nums ? "\nYour first pick used these lines: " + nums + "." : "") +
      "\nPick again and fix them. Change only what is needed: keep your other pieces when they still fit, keep a piece that states the result, and keep each piece under 10 seconds. Every other rule and the JSON format stay the same.";
    result[lastUserIdx].content += suffix;
  }
  return result;
}

/**
 * @param {{ pieces: Piece[], checks?: { state: string }[] }} first
 * @param {{ pieces: Piece[], checks?: { state: string }[] }} second
 * @param {Line[]} lines
 * @param {Scene[]} scenes
 * @returns {boolean}
 */
export function betterPick(first, second, lines, scenes) {
  const firstGaps = storyGaps(first.pieces, lines, scenes).length;
  const secondGaps = storyGaps(second.pieces, lines, scenes).length;
  if (secondGaps >= firstGaps) return false;
  // Fixing the opening must not cost the rest of the story (a result piece dropped).
  if (second.pieces.length < Math.min(3, first.pieces.length)) return false;

  const firstFails = (first.checks || []).filter((c) => c.state === "fail").length;
  const secondFails = (second.checks || []).filter((c) => c.state === "fail").length;
  if (secondFails > firstFails) return false;

  return true;
}

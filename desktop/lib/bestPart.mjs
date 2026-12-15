// Pure helpers for the AI best-part picker that chooses one continuous segment of a talking video.
// No imports; the desktop shell wires these into the Studio chat call.

/**
 * @typedef {{ start: number, end: number, text: string }} BestPartLine
 * @typedef {{ lines: BestPartLine[], min: number, max: number, about: string, scenes?: { time: number, shows: string, tags: string[] }[] }} BestPartAsk
 * @typedef {{ start: number, end: number, why: string, words: string }} BestPartResult
 */

/**
 * True when `ask` is a usable best-part request: an object with `lines` (array of 1..600 items,
 * each `{ start: finite number >= 0, end: finite number > start, text: string of at most 500 chars }`),
 * `min` and `max` (finite numbers with 0 < min <= max <= 600), and `about` (string of at most 600 chars).
 * @param {unknown} ask
 * @returns {boolean}
 */
export function validBestPartAsk(ask) {
  if (!ask || typeof ask !== "object") return false;
  const a = /** @type {{ lines?: unknown, min?: unknown, max?: unknown, about?: unknown }} */ (ask);
  if (!Array.isArray(a.lines)) return false;
  if (a.lines.length < 1 || a.lines.length > 600) return false;
  for (const line of a.lines) {
    if (!line || typeof line !== "object") return false;
    const l = /** @type {{ start?: unknown, end?: unknown, text?: unknown }} */ (line);
    if (typeof l.start !== "number" || !Number.isFinite(l.start) || l.start < 0) return false;
    if (typeof l.end !== "number" || !Number.isFinite(l.end) || l.end <= l.start) return false;
    if (typeof l.text !== "string") return false;
    if (l.text.length > 500) return false;
  }
  if (typeof a.min !== "number" || !Number.isFinite(a.min) || a.min <= 0) return false;
  if (typeof a.max !== "number" || !Number.isFinite(a.max) || a.max > 600) return false;
  if (a.min > a.max) return false;
  if (typeof a.about !== "string") return false;
  if (a.about.length > 600) return false;
  if (a.scenes !== undefined) {
    if (!Array.isArray(a.scenes)) return false;
    if (a.scenes.length > 40) return false;
    for (const scene of a.scenes) {
      if (!scene || typeof scene !== "object") return false;
      const s = /** @type {{ time?: unknown, shows?: unknown, tags?: unknown }} */ (scene);
      if (typeof s.time !== "number" || !Number.isFinite(s.time) || s.time < 0) return false;
      if (typeof s.shows !== "string" || s.shows.length > 120) return false;
      if (!Array.isArray(s.tags)) return false;
      if (s.tags.length > 8) return false;
      for (const tag of s.tags) {
        if (typeof tag !== "string" || tag.length > 30) return false;
      }
    }
  }
  return true;
}

/**
 * Splits a fragment's text at sentence ends (after . ! or ?, plus an optional closing quote or
 * bracket, followed by a space). Returns an array of pieces. Does not split on dots not followed
 * by a space (e.g. "0.5").
 * @param {string} text
 * @returns {string[]}
 */
function splitFragmentText(text) {
  const pieces = [];
  let current = "";
  for (let i = 0; i < text.length; i++) {
    current += text[i];
    if (/[.!?]/.test(text[i])) {
      let j = i + 1;
      if (j < text.length && /["')\]]/.test(text[j])) {
        j++;
      }
      if (j < text.length && text[j] === " ") {
        pieces.push(current);
        current = "";
        i = j; // skip the space
      }
    }
  }
  if (current.length > 0) {
    pieces.push(current);
  }
  return pieces.length > 0 ? pieces : [text];
}

/**
 * Merges consecutive caption fragments into whole sentences. Before merging, each fragment is split
 * at internal sentence boundaries. A group ends when its text ends with . ! or ? (a closing quote
 * or bracket may follow), or when adding the next fragment would make the group longer than 25
 * seconds.
 * @param {BestPartLine[]} lines
 * @returns {BestPartLine[]}
 */
export function sentenceLines(lines) {
  if (!lines || lines.length === 0) return [];

  // Pre-split fragments
  const splitLines = [];
  for (const line of lines) {
    const pieces = splitFragmentText(line.text);
    const totalChars = line.text.length;
    const duration = line.end - line.start;
    let accumulatedChars = 0;
    for (let k = 0; k < pieces.length; k++) {
      const piece = pieces[k];
      const pieceChars = piece.length;
      const start = line.start + (accumulatedChars / totalChars) * duration;
      accumulatedChars += pieceChars;
      const end = line.start + (accumulatedChars / totalChars) * duration;
      splitLines.push({ start, end, text: piece });
    }
  }

  const result = [];
  let current = { start: splitLines[0].start, end: splitLines[0].end, text: splitLines[0].text };

  for (let i = 1; i < splitLines.length; i++) {
    const next = splitLines[i];
    const endsSentence = /[.!?]["')\]]?\s*$/.test(current.text);
    const wouldExceed = next.end - current.start > 25;

    if (endsSentence || wouldExceed) {
      result.push(current);
      current = { start: next.start, end: next.end, text: next.text };
    } else {
      current.end = next.end;
      current.text = current.text + " " + next.text;
    }
  }
  result.push(current);
  return result;
}

const RISKY_CLAIM_REGEX = /\b100\s*%|\b100\s+percent\b|\bbest\b|\beradicat\w*|\beliminat\w*|\bcure[sd]?\b|\bkill(?:s|ed|ing)?\s+(?:germs|bacteria|virus(?:es)?|mold)\b|\bhealth\w*|\ballerg\w*|\basthma\b|\bmedical\w*/i;

/**
 * Builds the chat messages: a system message describing the task, then one user message with the
 * about text and one line per caption in the form "<n> | <start>-<end> | <text>".
 * @param {BestPartAsk} ask
 * @returns {{ role: string, content: string }[]}
 */
export function bestPartMessages(ask) {
  const system = {
    role: "system",
    content:
      "You pick ONE continuous part of a video to post on TikTok, between " +
      ask.min +
      " and " +
      ask.max +
      " seconds long. It must open on a strong first sentence that makes a viewer stay, show the cat or the problem early, make sense on its own and end on a finished sentence. Lines marked [CLAIM] must not be in the part you pick, unless no part of the right length avoids them. Do not pick an intro such as \"my next recommendation\". The part must be about the cat or the smell problem, not mainly about the product or a list of things to buy; the product may come in after. Prefer a part where something happens (a reaction, something funny the cat does, a mess being cleaned, a story) over one where the cat only sits there. In \"why\", say in plain words what the part is about and what happens in it. If every possible part is mainly about the product, still pick the best one and say so in \"why\". Reply with JSON only: {\"first\": <line number>, \"last\": <line number>, \"why\": \"<one short plain sentence under 15 words>\"}.",
  };
  const merged = sentenceLines(ask.lines);
  const lines = merged.map(
    (l, i) => {
      let text = l.text;
      if (RISKY_CLAIM_REGEX.test(text)) {
        text += " [CLAIM]";
      }
      return (i + 1) + " | " + l.start.toFixed(1) + "-" + l.end.toFixed(1) + " | " + text;
    },
  );
  const user = {
    role: "user",
    content: "What the video is about: " + ask.about + "\n" + lines.join("\n"),
  };
  return [system, user];
}

/**
 * Cleans the model's reply text into a BestPartResult, or null when it holds no usable JSON object
 * or the chosen span cannot be made to fit between min and max seconds. Takes the text from the
 * first "{" to the last "}", parses it, validates first/last as integers within the line range,
 * then adjusts the span on whole lines so its length fits [min, max]. Pads the start back by up to
 * 0.2s (never earlier than the previous line's end) and the end forward by up to 0.3s (never later
 * than the next line's start), rounding both to 2 decimals.
 * @param {unknown} content
 * @param {BestPartAsk} ask
 * @returns {BestPartResult | null}
 */
export function parseBestPartReply(content, ask) {
  if (typeof content !== "string") return null;
  const firstBrace = content.indexOf("{");
  const lastBrace = content.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace < firstBrace) return null;
  const slice = content.slice(firstBrace, lastBrace + 1);
  let obj;
  try {
    obj = JSON.parse(slice);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const o = /** @type {Record<string, unknown>} */ (obj);

  const lines = sentenceLines(ask.lines);
  const firstRaw = o.first;
  const lastRaw = o.last;
  if (typeof firstRaw !== "number" || !Number.isInteger(firstRaw)) return null;
  if (typeof lastRaw !== "number" || !Number.isInteger(lastRaw)) return null;
  let first = firstRaw;
  let last = lastRaw;
  if (first < 1 || last < first || last > lines.length) return null;

  let length = lines[last - 1].end - lines[first - 1].start;
  while (length > ask.max && last > first) {
    last -= 1;
    length = lines[last - 1].end - lines[first - 1].start;
  }
  while (length < ask.min && last < lines.length) {
    const nextLength = lines[last].end - lines[first - 1].start;
    if (nextLength > ask.max) break;
    last += 1;
    length = nextLength;
  }
  while (length < ask.min && first > 1) {
    const prevLength = lines[last - 1].end - lines[first - 2].start;
    if (prevLength > ask.max) break;
    first -= 1;
    length = prevLength;
  }
  if (length < ask.min || length > ask.max) return null;

  const firstLine = lines[first - 1];
  const lastLine = lines[last - 1];
  let start = firstLine.start - 0.2;
  if (first > 1) {
    const prevEnd = lines[first - 2].end;
    if (start < prevEnd) start = prevEnd;
  }
  if (start < 0) start = 0;
  let end = lastLine.end + 0.3;
  if (last < lines.length) {
    const nextStart = lines[last].start;
    if (end > nextStart) end = nextStart;
  }
  start = Math.round(start * 100) / 100;
  end = Math.round(end * 100) / 100;

  let why = typeof o.why === "string" ? o.why.trim() : "";
  if (why.length > 200) {
    const cut = why.slice(0, 200);
    const lastSpace = cut.lastIndexOf(" ");
    if (lastSpace > 0) {
      why = cut.slice(0, lastSpace);
    } else {
      why = cut;
    }
  }

  const words = lines.slice(first - 1, last).map((l) => l.text).join(" ");

  return { start, end, why, words };
}

/**
 * @typedef {Object} Sentence
 * @property {number} n
 * @property {number} start
 * @property {number} end
 * @property {string} text
 */

/**
 * @typedef {Object} Again
 * @property {Pick[]} picks
 * @property {number} total
 */

/**
 * @typedef {Object} PartsAsk
 * @property {Sentence[]} sentences
 * @property {string[]} parts
 * @property {string[]} leaveOut
 * @property {number} [target]
 * @property {Again} [again]
 */

/**
 * @typedef {Object} Pick
 * @property {number} part
 * @property {number} first
 * @property {number} last
 */

/**
 * @typedef {Object} PartsResult
 * @property {Pick[]} picks
 * @property {number[]} none
 */

export const PARTS_MAX_TOKENS = 600;

export const PARTS_SYSTEM =
  "You match the parts of a video that a producer wants to keep to the video's sentences. You get the sentences, numbered, each with its start time and its length in seconds; then the parts to keep, numbered, in the producer's own words; then what must be left out. For each part give the first and the last sentence number of that part: a run of sentences that follow one another. Reply with only a JSON array and no other text: [{\"part\":1,\"first\":3,\"last\":5},{\"part\":2,\"none\":true}]. Rules: whole sentences only. A part given as a quoted line starts at the sentence that holds that line. A part named by what is shown or measured (a reading, a comparison, a time-lapse, a logo, a closing) is the sentences that talk about it. Clock times or numbers in a part's words may be things said in the video, so look for them in the sentences. A part named only by its job (hook, setup, intro, ending) is the fewest sentences that do that job, usually one or two. Check every sentence you pick against the leave-out list by its words: a sentence that names or explains a thing on that list is never picked, and the part stops before it. Parts must not overlap, and each part gets one answer. Use \"none\" only when no sentence fits the part. When a target length is given, the lengths of the sentences you pick should add up to about that many seconds or less: if everything named does not fit, keep in each part the sentences it needs most (the line that states the result, the reading, the number) and leave out the asides, but never drop a whole part.";

/**
 * @param {unknown} ask
 * @returns {boolean}
 */
export function validPartsAsk(ask) {
  if (typeof ask !== "object" || ask === null) {
    return false;
  }
  const a = /** @type {any} */ (ask);
  if (!Array.isArray(a.sentences)) {
    return false;
  }
  if (a.sentences.length < 1 || a.sentences.length > 400) {
    return false;
  }
  for (const s of a.sentences) {
    if (typeof s !== "object" || s === null) {
      return false;
    }
    if (typeof s.n !== "number" || !Number.isFinite(s.n)) {
      return false;
    }
    if (typeof s.start !== "number" || !Number.isFinite(s.start)) {
      return false;
    }
    if (typeof s.end !== "number" || !Number.isFinite(s.end)) {
      return false;
    }
    if (typeof s.text !== "string") {
      return false;
    }
  }
  if (!Array.isArray(a.parts)) {
    return false;
  }
  if (a.parts.length < 1 || a.parts.length > 12) {
    return false;
  }
  for (const p of a.parts) {
    if (typeof p !== "string") {
      return false;
    }
  }
  if (!Array.isArray(a.leaveOut)) {
    return false;
  }
  if (a.leaveOut.length > 8) {
    return false;
  }
  for (const l of a.leaveOut) {
    if (typeof l !== "string") {
      return false;
    }
  }
  if (a.target !== undefined) {
    if (typeof a.target !== "number" || !Number.isFinite(a.target)) {
      return false;
    }
  }
  if (a.again !== undefined) {
    if (typeof a.again !== "object" || a.again === null) {
      return false;
    }
    if (!Array.isArray(a.again.picks)) {
      return false;
    }
    if (a.again.picks.length > 12) {
      return false;
    }
    for (const p of a.again.picks) {
      if (typeof p !== "object" || p === null) {
        return false;
      }
      if (typeof p.part !== "number" || !Number.isInteger(p.part)) {
        return false;
      }
      if (typeof p.first !== "number" || !Number.isInteger(p.first)) {
        return false;
      }
      if (typeof p.last !== "number" || !Number.isInteger(p.last)) {
        return false;
      }
    }
    if (typeof a.again.total !== "number" || !Number.isFinite(a.again.total)) {
      return false;
    }
  }
  return true;
}

/**
 * @param {number} seconds
 * @returns {string}
 */
function clock(seconds) {
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * @param {PartsAsk} ask
 * @returns {{ role: "system" | "user", content: string }[]}
 */
export function partsMessages(ask) {
  let content = "Sentences:\n";
  for (const s of ask.sentences) {
    const secs = (s.end - s.start).toFixed(1);
    const text = s.text.slice(0, 300);
    content += `${s.n}. [${clock(s.start)}, ${secs} s] ${text}\n`;
  }
  content += "\nParts to keep:\n";
  for (let i = 0; i < ask.parts.length; i++) {
    content += `${i + 1}. ${ask.parts[i]}\n`;
  }
  content += "\n";
  if (ask.leaveOut.length === 0) {
    content += "Leave out: nothing named.\n";
  } else {
    content += "Leave out:\n";
    for (const item of ask.leaveOut) {
      content += `- ${item}\n`;
    }
  }
  if (typeof ask.target === "number") {
    content += `\nTarget length: about ${Math.round(ask.target)} seconds in all.\n`;
  }
  return [
    { role: "system", content: PARTS_SYSTEM },
    { role: "user", content }
  ];
}

/**
 * @param {PartsAsk} ask
 * @returns {{ role: "system" | "user", content: string }[]}
 */
export function trimMessages(ask) {
  const msgs = partsMessages(ask);
  if (!ask.again || typeof ask.target !== "number") {
    return msgs;
  }
  const picks = JSON.stringify(ask.again.picks);
  const total = Math.round(ask.again.total);
  const target = Math.round(ask.target);
  const extra = `Your first answer was: ${picks}\nThose sentences add up to ${total} seconds, and the target is about ${target} seconds. Answer again, narrowed so the total is ${target} seconds or less: inside the parts, drop the sentences the story needs least (an aside, a second explanation, extra setup, a greeting). Keep every part, keep each part a run of sentences that follow one another, and keep the sentence that holds a quoted line. Reply with only the JSON array.`;
  msgs[1].content += `\n${extra}`;
  return msgs;
}

/**
 * @param {unknown} text
 * @param {number} partCount
 * @param {number} sentenceCount
 * @returns {PartsResult | null}
 */
export function parsePartsReply(text, partCount, sentenceCount) {
  if (typeof text !== "string") {
    return null;
  }
  const first = text.indexOf("[");
  const last = text.lastIndexOf("]");
  if (first === -1 || last === -1 || last < first) {
    return null;
  }
  const slice = text.slice(first, last + 1);
  let parsed;
  try {
    parsed = JSON.parse(slice);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) {
    return null;
  }
  const picks = [];
  const none = [];
  const seen = new Set();
  for (const item of parsed) {
    if (typeof item !== "object" || item === null) {
      continue;
    }
    const part = item.part;
    if (typeof part !== "number" || !Number.isInteger(part) || part < 1 || part > partCount) {
      continue;
    }
    if (seen.has(part)) {
      continue;
    }
    seen.add(part);
    if (item.none === true) {
      none.push(part);
      continue;
    }
    const first = item.first;
    const last = item.last;
    if (
      typeof first === "number" &&
      Number.isInteger(first) &&
      typeof last === "number" &&
      Number.isInteger(last) &&
      first >= 1 &&
      last <= sentenceCount &&
      first <= last
    ) {
      picks.push({ part, first, last });
    } else {
      none.push(part);
    }
  }
  for (let i = 1; i <= partCount; i++) {
    if (!seen.has(i)) {
      none.push(i);
    }
  }
  none.sort((a, b) => a - b);
  return { picks, none };
}

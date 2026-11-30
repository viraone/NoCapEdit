// The Insights results on an Instagram screen, worked out from the screen's nodes (parseUi).
// Reading only: nothing here taps anything.

/** @typedef {{ id: string, text: string, desc: string, x: number, y: number }} Node */

export const BEFORE_MS = 20 * 60 * 1000;
export const AFTER_MS = 5 * 60 * 1000;

const MONTHS = {
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
  july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
};

/**
 * "November 30 at 10:27 AM" -> local time in ms. The text has no year: pick the year that puts it
 * nearest to `near`. A narrow no-break space (U+202F) may sit before AM/PM. "12:05 AM" is just after
 * midnight, "12:05 PM" just after noon. Anything else -> null.
 */
export function insightDate(/** @type {string} */ text, /** @type {number} */ near) {
  if (typeof text !== "string") return null;
  const cleaned = text.replace(/\u202F/g, " ").replace(/\s+/g, " ").trim();
  const m = cleaned.match(/^([A-Za-z]+)\s+(\d{1,2})\s+at\s+(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return null;
  const month = MONTHS[m[1].toLowerCase()];
  if (month === undefined) return null;
  const day = Number(m[2]);
  let hour = Number(m[3]);
  const minute = Number(m[4]);
  const mer = m[5].toUpperCase();
  if (day < 1 || day > 31 || hour < 1 || hour > 12 || minute < 0 || minute > 59) return null;
  if (mer === "PM" && hour !== 12) hour += 12;
  if (mer === "AM" && hour === 12) hour = 0;
  const nearDate = new Date(near);
  const year = nearDate.getFullYear();
  let best = null;
  let bestDiff = Infinity;
  for (const y of [year - 1, year, year + 1]) {
    const d = new Date(y, month, day, hour, minute, 0, 0);
    const diff = Math.abs(d.getTime() - near);
    if (diff < bestDiff) { bestDiff = diff; best = d; }
  }
  return best ? best.getTime() : null;
}

/** Parse a row-age text like "4h", "35m", "2d", "1w" into ms, or null when it is not one. */
function parseAge(/** @type {string} */ text) {
  const m = String(text).trim().match(/^(\d+)\s*([smhdw])$/i);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  const ms = { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000, w: 7 * 24 * 60 * 60 * 1000 }[unit];
  return n * ms;
}

/** The unit (in ms) of a row-age text like "4h", or null when it is not one. */
function ageUnit(/** @type {string} */ text) {
  const m = String(text).trim().match(/^(\d+)\s*([smhdw])$/i);
  if (!m) return null;
  return { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000, w: 7 * 24 * 60 * 60 * 1000 }[m[2].toLowerCase()];
}

/**
 * The row-age nodes (id "ig_text") whose age differs from ageMs by at most 1.5 of their own unit.
 * Example: ageMs = 4 hours keeps "4h" and "5h", not "2h"; ageMs = 30 hours keeps "1d".
 */
export function rowsAged(/** @type {Node[]} */ nodes, /** @type {number} */ ageMs) {
  /** @type {Node[]} */
  const out = [];
  for (const n of nodes) {
    if (n.id !== "ig_text") continue;
    const age = parseAge(n.text);
    if (age === null) continue;
    const unit = ageUnit(n.text);
    if (unit === null) continue;
    if (Math.abs(age - ageMs) <= 1.5 * unit) out.push(n);
  }
  return out;
}

/** The largest row age in view in ms, 0 when none. */
export function oldestInView(/** @type {Node[]} */ nodes) {
  let best = 0;
  for (const n of nodes) {
    if (n.id !== "ig_text") continue;
    const age = parseAge(n.text);
    if (age === null) continue;
    if (age > best) best = age;
  }
  return best;
}

/**
 * A string that tells rows apart: the texts of all nodes whose y is from row.y - 20 to row.y + 80,
 * joined with "|".
 */
export function rowKey(/** @type {Node[]} */ nodes, /** @type {Node} */ row) {
  const texts = [];
  for (const n of nodes) {
    if (n.y >= row.y - 20 && n.y <= row.y + 80) texts.push(n.text);
  }
  return texts.join("|");
}

/** Parse an Insights number like "16", "1,204", "1.2K" (1200) or "3M" into a number, or null. */
function parseNumber(/** @type {string} */ text) {
  const cleaned = String(text).trim().replace(/,/g, "");
  const m = cleaned.match(/^(\d+(?:\.\d+)?)([KMB])?$/i);
  if (!m) return null;
  const value = Number(m[1]);
  if (!Number.isFinite(value)) return null;
  const suffix = m[2] ? m[2].toUpperCase() : "";
  const mult = suffix === "K" ? 1000 : suffix === "M" ? 1000000 : suffix === "B" ? 1000000000 : 1;
  return value * mult;
}

const INSIGHT_LABELS = {
  "views": "views",
  "viewers": "viewers",
  "likes": "likes",
  "replies": "replies",
  "shares": "shares",
  "link clicks": "linkClicks",
  "profile visits": "profileVisits",
};

/**
 * The Insights screen shows a name on the left (x about 100) and its number at the right (x about
 * 1020) on the same line (y within 30). Return an object with only the ones found. A name with x over
 * 400 is a chart heading and is ignored. The number node must have x over 700.
 */
export function insightNumbers(/** @type {Node[]} */ nodes) {
  /** @type {Record<string, number>} */
  const result = {};
  for (const name of nodes) {
    const key = INSIGHT_LABELS[name.text.trim().toLowerCase()];
    if (!key) continue;
    if (name.x > 400) continue;
    const number = nodes.find((n) => n !== name && n.x > 700 && Math.abs(n.y - name.y) <= 30);
    if (!number) continue;
    const value = parseNumber(number.text);
    if (value === null) continue;
    result[key] = value;
  }
  return result;
}

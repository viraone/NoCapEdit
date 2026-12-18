// @ts-check
// Builds the "here is the list" caption from the sign-up sheet's CSV. It decides who gets
// @mentioned, so a cell that is not clearly a username is left out and the name stands alone.
import { typeable } from "./phone.mjs";

const HASHTAGS = ["#SeattleComedy", "#SeattleStandUp", "#SeattleLiveEvents", "#SeattleThingsToDo", "#PNWComedy"];

/** Rows of a CSV export: a quoted cell may hold commas, doubled quotes and line breaks. @param {string} text */
export function parseCsv(text) {
  /** @type {string[][]} */
  const rows = [[]];
  let cell = "";
  for (const [token] of text.replace(/\r\n?/g, "\n").matchAll(/"(?:[^"]|"")*"|[,\n]|[^",\n]+|"/g)) {
    if (token === "," || token === "\n") {
      rows[rows.length - 1].push(cell);
      cell = "";
      if (token === "\n") rows.push([]);
    } else cell += token.length > 1 && token.startsWith('"') ? token.slice(1, -1).replaceAll('""', '"') : token;
  }
  rows[rows.length - 1].push(cell);
  return rows;
}

// Letters that do not come apart into a plain letter and an accent, spelled the usual way.
const SPELLED = new Map(Object.entries({ ø: "o", Ø: "O", ł: "l", Ł: "L", đ: "d", Đ: "D", ı: "i", æ: "ae", Æ: "Ae", œ: "oe", Œ: "Oe", ß: "ss", þ: "th", Þ: "Th", ð: "d", Ð: "D", "ʼ": "'" }));

// The phone types plain keyboard characters only. `lost` says a letter had no plain spelling.
function spell(/** @type {string} */ v) {
  const whole = [...v.normalize("NFC")].map((c) => SPELLED.get(c) ?? c).join("").normalize("NFKD").replace(/\p{M}/gu, "");
  const { lines, dropped } = typeable(whole.replace(/\s+/g, " "));
  return { text: lines.join(" ").replace(/\s+/g, " ").trim(), lost: dropped.some((c) => /\p{L}/u.test(c)) };
}
const plain = (/** @type {string | undefined} */ v) => spell(v ?? "").text;
// An Instagram name has plain letters only: dropping or respelling one would mention somebody else.
const username = (/** @type {string} */ v) => {
  const whole = v.normalize("NFKC");
  if (/(?![A-Za-z])\p{L}/u.test(whole)) return null;
  const name = plain(whole).replace(/^@/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(name) && !/^(na|none|no|nil)$/i.test(name) ? name : null;
};

/** @param {string[][]} rows @param {{ now?: number, random?: () => number }} [deps] */
export function lineupCaption(rows, { now = Date.now(), random = Math.random } = {}) {
  const head = (rows[0] ?? []).map((c) => plain(c).toUpperCase());
  if (!head.includes("NAME") || !head.includes("INSTAGRAM")) return { ok: false, reason: "The sheet has no NAME and INSTAGRAM columns." };
  const cell = (/** @type {string[]} */ row, /** @type {string} */ column) => plain(row[head.indexOf(column)]);
  const raw = (/** @type {string[]} */ row, /** @type {string} */ column) => row[head.indexOf(column)] ?? "";
  const comics = rows.slice(1).map((r) => {
    const written = raw(r, "NAME").replace(/\p{Cf}/gu, "").replace(/\s+/g, " ").trim();
    const { text, lost } = spell(written);
    const name = lost && !/[A-Za-z0-9]/.test(text) ? "" : text; // only punctuation left is no name
    return { written, name, unsure: lost || !name, handle: username(raw(r, "INSTAGRAM")), set: cell(r, "SET"), sent: Date.parse(cell(r, "TIME SUBMITTED")) || 0 };
  }).filter((c) => c.written); // a name the phone cannot type keeps its place, so no role moves up
  if (!comics.length) return { ok: false, reason: "The sheet has no names on it." };
  const [host, ...others] = comics; // the top of the sheet opens the show
  // The long sets name themselves: the only 10 is the feature, the only 15 the headliner.
  const only = (/** @type {string} */ set) => (others.filter((c) => c.set === set).length === 1 ? others.find((c) => c.set === set) : undefined);
  const feature = only("10");
  const headliner = only("15");
  const who = (/** @type {typeof host} */ c) => [c.name, c.handle && `@${c.handle}`].filter(Boolean).join(" ");
  const line = (/** @type {typeof host} */ c, /** @type {string} */ role) => (who(c) ? `${role}${who(c)}` : "");
  const tags = HASHTAGS.map((tag) => ({ tag, at: random() })).sort((a, b) => a.at - b.at).map((t) => t.tag);
  const list = others.map((c) => line(c, c === feature ? "Feature: " : c === headliner ? "Headliner: " : ""));
  const order = [line(host, "Host: "), ...list].filter(Boolean);
  const caption = ["Here is the list for tomorrow night at The Rickshaw: @rickshawseattle", "", ...order,
    "", "Location: Rickshaw Restaurant & Lounge", "Time: 7-9", "", tags.join(" ")].join("\n");
  const newest = Math.max(...comics.map((c) => c.sent));
  return { ok: true, caption, count: comics.length, noHandle: comics.filter((c) => !c.handle && c.name).map((c) => c.name),
    changed: comics.filter((c) => c.unsure).map((c) => ({ sheet: c.written, caption: who(c) })),
    feature: (feature && (feature.name || who(feature))) || null, headliner: (headliner && (headliner.name || who(headliner))) || null,
    stale: newest > 0 && now - newest > 6 * 86_400_000 };
}

/**
 * Every usable Instagram name on the sheet, for the Story's Mentions box. Same rule as the caption:
 * a cell that is not clearly a plain username is never respelled into one, it is only reported.
 * @param {string[][]} rows
 * @returns {{ ok: true, handles: string[], skipped: string[] } | { ok: false, reason: string }}
 */
export function lineupHandles(rows) {
  const head = (rows[0] ?? []).map((c) => plain(c).toUpperCase());
  if (!head.includes("INSTAGRAM")) return { ok: false, reason: "The sheet has no INSTAGRAM column." };
  const at = (/** @type {string[]} */ row, /** @type {string} */ column) => (head.includes(column) ? plain(row[head.indexOf(column)]) : "");
  /** @type {string[]} */
  const handles = [];
  /** @type {string[]} */
  const skipped = [];
  for (const row of rows.slice(1)) {
    const cell = at(row, "INSTAGRAM");
    if (!cell) continue;
    const handle = username(row[head.indexOf("INSTAGRAM")] ?? "");
    if (!handle) skipped.push(at(row, "NAME") || cell);
    else if (!handles.some((h) => h.toLowerCase() === handle.toLowerCase())) handles.push(handle);
  }
  if (!handles.length) return { ok: false, reason: "The sheet has no Instagram names on it." };
  return { ok: true, handles, skipped };
}

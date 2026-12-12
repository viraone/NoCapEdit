// @ts-check
// Builds the "here is the list" caption from the sign-up sheet's CSV. It decides who gets
// @mentioned, so a cell that is not clearly a username is left out and the name stands alone.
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

// The phone types plain keyboard characters only.
const plain = (/** @type {string | undefined} */ v) => (v ?? "").normalize("NFKD").replace(/[^ -~\n\t]/g, "").replace(/\s+/g, " ").trim();
const username = (/** @type {string} */ v) => {
  const name = v.replace(/^@/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(name) && !/^(na|none|no|nil)$/i.test(name) ? name : null;
};

/** @param {string[][]} rows @param {{ now?: number, random?: () => number }} [deps] */
export function lineupCaption(rows, { now = Date.now(), random = Math.random } = {}) {
  const head = (rows[0] ?? []).map((c) => plain(c).toUpperCase());
  if (!head.includes("NAME") || !head.includes("INSTAGRAM")) return { ok: false, reason: "The sheet has no NAME and INSTAGRAM columns." };
  const cell = (/** @type {string[]} */ row, /** @type {string} */ column) => plain(row[head.indexOf(column)]);
  const comics = rows.slice(1)
    .map((r) => ({ name: cell(r, "NAME"), handle: username(cell(r, "INSTAGRAM")), set: cell(r, "SET"), sent: Date.parse(cell(r, "TIME SUBMITTED")) || 0 }))
    .filter((c) => c.name);
  if (!comics.length) return { ok: false, reason: "The sheet has no names on it." };
  const [host, ...others] = comics; // the top of the sheet opens the show
  // The long sets name themselves: the only 10 is the feature, the only 15 the headliner.
  const only = (/** @type {string} */ set) => (others.filter((c) => c.set === set).length === 1 ? others.find((c) => c.set === set) : undefined);
  const feature = only("10");
  const headliner = only("15");
  const line = (/** @type {typeof host} */ c, /** @type {string} */ role) => `${role}${c.name}${c.handle ? ` @${c.handle}` : ""}`;
  const tags = HASHTAGS.map((tag) => ({ tag, at: random() })).sort((a, b) => a.at - b.at).map((t) => t.tag);
  const list = others.map((c) => line(c, c === feature ? "Feature: " : c === headliner ? "Headliner: " : ""));
  const caption = ["Here is the list for tomorrow night at The Rickshaw: @rickshawseattle", "", line(host, "Host: "), ...list,
    "", "Location: Rickshaw Restaurant & Lounge", "Time: 7-9", "", tags.join(" ")].join("\n");
  const newest = Math.max(...comics.map((c) => c.sent));
  return { ok: true, caption, count: comics.length, noHandle: comics.filter((c) => !c.handle).map((c) => c.name),
    feature: feature?.name ?? null, headliner: headliner?.name ?? null, stale: newest > 0 && now - newest > 6 * 86_400_000 };
}

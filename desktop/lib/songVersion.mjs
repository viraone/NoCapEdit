// Instagram lists many well-known songs only with a version label on the title: "Party Up (Up in Here)
// [Re-Recorded]", "Hotel California (2013 Remaster)", "I Get Around (Album Version (Edited))". The title
// asked for, taken from Apple's list, has none, so no row was "exactly" the song and five scheduled
// Stories were not shared (2026-12-14). This is the rule for those rows. Only labels on the list below
// count, so live, remix, sped up, slowed and cover versions are still refused.

/** @typedef {import("./phone.mjs").UiNode} UiNode */

const plain = (/** @type {string} */ s) =>
  s.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[‘’]/g, "'").toLowerCase().replace(/\s+/g, " ").trim();

const PREFIX = "select track ";
const TAIL = /(?:,\s*explicit)?(?:,\s*\d+:\d{2})?\s*$/i;
const EXPLICIT = /,\s*explicit\b(?=(,\s*\d+:\d{2})?\s*$)/i;
const LABELS = [
  /^(\d{4} )?(digital )?remaster(ed)?( \d{4})?( version)?$/,
  /^re-?recorded( version)?$/,
  /^(album|single|original|radio|clean|explicit) (version|edit)$/,
  /^(edited|clean|mono|stereo)$/,
];

/**
 * Whether a music row is this title by exactly this artist with only version labels added after it.
 * @param {string} desc "Select track <title> by <artists>[,explicit],<m:ss>"
 * @param {string} title @param {string} artist
 * @returns {{ title: string, artist: string } | null} as Instagram wrote them
 */
export function versionTrack(desc, title, artist) {
  const t = plain(title);
  const a = plain(artist);
  if (!t || !a || !desc.toLowerCase().startsWith(PREFIX)) return null;
  const written = desc.slice(PREFIX.length).trim().replace(TAIL, "");
  const by = written.toLowerCase().lastIndexOf(" by ");
  if (by === -1 || plain(written.slice(by + 4)) !== a) return null;
  const rowTitle = plain(written.slice(0, by));
  if (!rowTitle.startsWith(t)) return null;
  const rest = rowTitle.slice(t.length).trim();
  if (!/^[([].*[)\]]$/.test(rest)) return null;
  const labels = rest.split(/[()[\]/;,+]|\s[-–]\s/).map((s) => s.trim()).filter(Boolean);
  if (!labels.length || !labels.every((l) => LABELS.some((r) => r.test(l)))) return null;
  return { title: written.slice(0, by).trim(), artist: written.slice(by + 4).trim() };
}

/**
 * The labelled version to tap: a clean one before an explicit one (the user's choice), then the one
 * Instagram lists first. All of them are the same song by the same artist.
 * @param {UiNode[]} nodes @param {string} title @param {string} artist
 * @returns {UiNode | null}
 */
export function pickVersion(nodes, title, artist) {
  const rows = nodes.filter((n) => n.id !== "audio_bar_select_tap_target" && versionTrack(n.desc, title, artist));
  return rows.find((n) => !EXPLICIT.test(n.desc)) ?? rows[0] ?? null;
}

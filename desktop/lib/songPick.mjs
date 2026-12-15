// Which row of Instagram's music search is the song asked for. findTrack also accepts a version that
// merely has the artist among others, so "Bring Em Out" by T.I. matched the one by "T.I., Paul Wall"
// too: three matches, none picked, and a scheduled Story was not shared (2026-12-02).
import { baseTrack, findTrack, sameTrack } from "./phone.mjs";
import { pickVersion, versionTrack } from "./songVersion.mjs";

/** @typedef {import("./phone.mjs").UiNode} UiNode */

const plain = (/** @type {string} */ s) =>
  s.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[‘’]/g, "'").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * True when the row is that title with exactly that artist and nobody else.
 * @param {string} desc @param {string} title @param {string} artist
 */
export const byThemAlone = (desc, title, artist) => plain(sameTrack(desc, title, artist)?.artist ?? "") === plain(artist);

/**
 * findTrack, but the song by exactly that artist wins over versions with others on it. Without one,
 * findTrack's own rules stand.
 * @param {UiNode[]} nodes @param {string} title @param {string} artist
 * @param {boolean} [lastResort] Stories only: with no such row at all, baseTrack's row counts (see phone.mjs)
 */
export function pickTrack(nodes, title, artist, lastResort = false) {
  const all = findTrack(nodes, title, artist, lastResort);
  const alone = findTrack(nodes.filter((n) => byThemAlone(n.desc, title, artist)), title, artist);
  if (alone.count > 0) return { ...alone, seen: all.seen };
  // Stories only, and only when nothing is the song otherwise: the artist's own labelled version
  // ("[Re-Recorded]", "(2013 Remaster)"), see songVersion.mjs.
  const version = all.count === 0 && lastResort ? pickVersion(nodes, title, artist) : null;
  return version ? { row: version, count: 1, seen: all.seen } : all;
}

/**
 * What the player bar names, when it is the song asked for. For a row that only the last resort accepted,
 * the bar must name that very row's song: same title and artists as written, nothing wider.
 * @param {string} rowDesc the row that was tapped @param {string} barDesc the player bar
 * @param {string} title @param {string} artist
 * @returns {{ title: string, artist: string } | null}
 */
export function barNames(rowDesc, barDesc, title, artist) {
  if (sameTrack(rowDesc, title, artist)) return sameTrack(barDesc, title, artist);
  // A labelled version: the bar must name that very row, title and artist as written.
  const version = versionTrack(rowDesc, title, artist);
  if (version && !baseTrack(rowDesc, title, artist)) {
    const shown = versionTrack(barDesc, title, artist);
    return shown && plain(shown.title) === plain(version.title) && plain(shown.artist) === plain(version.artist) ? shown : null;
  }
  const row = baseTrack(rowDesc, title, artist);
  const bar = baseTrack(barDesc, title, artist);
  return row && bar && plain(row.title) === plain(bar.title) && plain(row.artist) === plain(bar.artist) ? bar : null;
}

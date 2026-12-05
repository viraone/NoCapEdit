// @ts-check
// A song on a post from the Post / Reel window: what the window asked for, and what the "New post" screen
// names, so Share is only tapped while the same song is still there.
import { findRow } from "./postWalk.mjs";

/**
 * Both boxes or neither: half a song is never guessed at.
 * @param {unknown} song @param {unknown} artist
 * @returns {{ ok: true, value: { title: string, artist: string } | null } | { ok: false, why: string }}
 */
export function songWanted(song, artist) {
  const clean = (/** @type {unknown} */ v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 120) : "");
  const title = clean(song);
  const by = clean(artist);
  if (!title && !by) return { ok: true, value: null };
  if (!title || !by) return { ok: false, why: "Type both the song and the artist." };
  return { ok: true, value: { title, artist: by } };
}

/**
 * The song the "New post" screen shows, as "title\nartist", or "" when it shows none. Starts from the top.
 * @param {Parameters<typeof findRow>[0]} phone
 */
export async function shownSong(phone) {
  for (let i = 0; i < 4; i++) {
    await phone.scroll("up");
    await phone.wait(700);
  }
  const row = await findRow(phone, (n) => n.id === "music_track_title");
  const text = (/** @type {string} */ id) => row?.nodes.find((n) => n.id === id)?.text.trim() ?? "";
  const title = text("music_track_title");
  const by = text("music_track_subtitle");
  return title && by ? `${title}\n${by}` : "";
}

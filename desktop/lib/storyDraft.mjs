// What Instagram's Story screen already has on it. A run must never build on an earlier draft: on
// 2026-12-02 Instagram showed the last run's unfinished Story instead of the new video.

/** @typedef {import("./phone.mjs").UiNode} UiNode */

/**
 * True when the Story carries any sticker, line of text or song. A video just handed over has none.
 * @param {UiNode[]} nodes
 */
export const hasStickers = (nodes) => nodes.some((n) => n.desc.includes("Sticker. Touch and hold"));

/**
 * True only when the screen clearly shows a muted Story with no song on it, so the song may be tried
 * again. Instagram takes the volume button away once a song is there.
 * @param {UiNode[]} nodes
 */
export const clearlyNoSong = (nodes) =>
  nodes.some((n) => n.desc === "Unmute volume") && !nodes.some((n) => n.desc.startsWith("Music Overlay Sticker"));

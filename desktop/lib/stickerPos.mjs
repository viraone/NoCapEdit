// Where a dragged link sticker goes. The preview and the saved Story speak in fractions of the 9:16
// Story picture (0,0 top left); the phone needs its own screen pixels.

/** The sticker's centre stays inside these: never off the picture, never down on Instagram's bin. */
export const POS_LIMITS = { minX: 0.15, maxX: 0.85, minY: 0.12, maxY: 0.86 };

/**
 * A saved or sent position, kept inside the limits; anything else is no position.
 * @param {unknown} value
 * @returns {{ x: number, y: number } | null}
 */
export function cleanLinkPos(value) {
  if (!value || typeof value !== "object") return null;
  const { x, y } = /** @type {{ x?: unknown, y?: unknown }} */ (value);
  if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const keep = (/** @type {number} */ n, /** @type {number} */ low, /** @type {number} */ high) => Math.round(Math.min(high, Math.max(low, n)) * 1000) / 1000;
  return { x: keep(x, POS_LIMITS.minX, POS_LIMITS.maxX), y: keep(y, POS_LIMITS.minY, POS_LIMITS.maxY) };
}

// On the emulator's 1080x2424 screen the Story picture spans the full width, from y=142 to y=2062
// (read 2026-12-07, Instagram 455). storySlotY and previewSpots agree with it.
const TOP = 142 / 2424;
const TALL = 1920 / 2424;

/**
 * @param {{ x: number, y: number }} pos
 * @param {{ width: number, height: number }} screen
 */
export function stickerTarget(pos, screen) {
  return { x: Math.round(pos.x * screen.width), y: Math.round(screen.height * (TOP + pos.y * TALL)) };
}

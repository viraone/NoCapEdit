import type { CoverPos } from "@/lib/coach/coverArt";
import { snapCoverPos } from "@/lib/coach/coverArt";

/**
 * Move the cover words by a drag. dx and dy are how far the pointer moved,
 * as fractions of the preview's displayed width and height.
 */
export function movedCoverPos(start: CoverPos, dx: number, dy: number): CoverPos {
  return snapCoverPos({ x: start.x + dx, y: start.y + dy });
}

/** How far a pointer moved, as a fraction of the displayed preview size. */
export function dragFraction(movedPixels: number, displayedPixels: number): number {
  if (!Number.isFinite(displayedPixels) || displayedPixels <= 0) return 0;
  return movedPixels / displayedPixels;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/**
 * Move the cover words by one arrow-key nudge: 1% of the picture, or 5% when
 * big is true. Left and up are negative. Any other key returns null. Unlike a
 * drag this never snaps to the middle, so a 1% nudge from x 0.5 gives 0.49.
 */
export function nudgedCoverPos(current: CoverPos, key: string, big: boolean): CoverPos | null {
  const step = big ? 0.05 : 0.01;
  let x = current.x;
  let y = current.y;
  switch (key) {
    case "ArrowLeft":
      x -= step;
      break;
    case "ArrowRight":
      x += step;
      break;
    case "ArrowUp":
      y -= step;
      break;
    case "ArrowDown":
      y += step;
      break;
    default:
      return null;
  }
  return {
    x: round4(Math.max(0, Math.min(1, x))),
    y: round4(Math.max(0, Math.min(1, y))),
  };
}

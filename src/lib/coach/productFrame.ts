/**
 * Pure maths for framing a product box inside a source picture shown in a
 * project frame with a "cover" fit, scaled by `zoom` and moved by `pan`.
 *
 * Pan is measured in frame widths (x) and frame heights (y). All box numbers
 * are fractions 0..1 of the SOURCE picture. Aspect = width / height.
 *
 * rx = Math.max(1, sourceAspect / frameAspect) * zoom  (frames wide the scaled picture is)
 * ry = Math.max(1, frameAspect / sourceAspect) * zoom  (frames tall the scaled picture is)
 */

export type Box = { left: number; right: number; top: number; bottom: number };

export type Framing = {
  sourceAspect: number;
  frameAspect: number;
  zoom: number;
  pan: { x: number; y: number };
};

/** How many frames wide the scaled picture is. */
function rxOf(f: Framing): number {
  return Math.max(1, f.sourceAspect / f.frameAspect) * f.zoom;
}

/** How many frames tall the scaled picture is. */
function ryOf(f: Framing): number {
  return Math.max(1, f.frameAspect / f.sourceAspect) * f.zoom;
}

/**
 * Visible part of the source picture inside the frame.
 * x start sx = (rx - 1) / (2 * rx) - pan.x / rx, width 1 / rx.
 * y start sy = (ry - 1) / (2 * ry) - pan.y / ry, height 1 / ry.
 */
export function visibleWindow(f: Framing): Box {
  const rx = rxOf(f);
  const ry = ryOf(f);
  const sx = (rx - 1) / (2 * rx) - f.pan.x / rx;
  const sy = (ry - 1) / (2 * ry) - f.pan.y / ry;
  return {
    left: sx,
    right: sx + 1 / rx,
    top: sy,
    bottom: sy + 1 / ry,
  };
}

/**
 * Share of the box's area that lies inside w, 0..1.
 * A zero-area box gives 0.
 */
export function shownShare(box: Box, w: Box): number {
  const bw = box.right - box.left;
  const bh = box.bottom - box.top;
  const area = bw * bh;
  if (area <= 0) return 0;

  const ix = Math.max(0, Math.min(box.right, w.right) - Math.max(box.left, w.left));
  const iy = Math.max(0, Math.min(box.bottom, w.bottom) - Math.max(box.top, w.top));
  return (ix * iy) / area;
}

/**
 * True when every edge of the box lies inside visibleWindow(f) allowing
 * `slack` (fraction of the source) outside.
 */
export function boxInside(box: Box, f: Framing, slack = 0.01): boolean {
  const w = visibleWindow(f);
  return (
    box.left >= w.left - slack &&
    box.right <= w.right + slack &&
    box.top >= w.top - slack &&
    box.bottom <= w.bottom + slack
  );
}

/**
 * The pan that centres the box in the window, along each axis separately.
 *
 * For x: target start s = (box.left + box.right) / 2 - (1 / rx) / 2, clamped
 * into [0, 1 - 1/rx] (when 1/rx is 1 or more the start is 0);
 * pan.x = (rx - 1) / 2 - rx * s. Same for y with ry and box.top / box.bottom.
 *
 * If an axis already shows that part of the box fully (box edges inside the
 * window on that axis) keep f.pan on that axis. In EVERY case (changed or
 * kept) clamp the result into +/- (rx - 1) / 2 for x and +/- (ry - 1) / 2 for y.
 */
export function panToShow(box: Box, f: Framing): { x: number; y: number } {
  const rx = rxOf(f);
  const ry = ryOf(f);
  const w = visibleWindow(f);

  const clampX = (v: number): number => {
    const lim = (rx - 1) / 2;
    return Math.max(-lim, Math.min(lim, v));
  };
  const clampY = (v: number): number => {
    const lim = (ry - 1) / 2;
    return Math.max(-lim, Math.min(lim, v));
  };

  let x: number;
  if (box.left >= w.left && box.right <= w.right) {
    x = f.pan.x;
  } else {
    const winW = 1 / rx;
    let s = (box.left + box.right) / 2 - winW / 2;
    if (winW >= 1) {
      s = 0;
    } else {
      s = Math.max(0, Math.min(1 - winW, s));
    }
    x = (rx - 1) / 2 - rx * s;
  }

  let y: number;
  if (box.top >= w.top && box.bottom <= w.bottom) {
    y = f.pan.y;
  } else {
    const winH = 1 / ry;
    let s = (box.top + box.bottom) / 2 - winH / 2;
    if (winH >= 1) {
      s = 0;
    } else {
      s = Math.max(0, Math.min(1 - winH, s));
    }
    y = (ry - 1) / 2 - ry * s;
  }

  return { x: clampX(x), y: clampY(y) };
}

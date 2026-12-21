import type { Frame } from "@/lib/captions/renderer";

export interface Placement {
  scale: number;
  dw: number;
  dh: number;
  dx: number;
  dy: number;
}

/** How far the picture may be panned each way, as a fraction of the frame, before one of its edges crosses the frame's edge. When the picture is larger than the frame this keeps the frame covered; when it is smaller (zoomed out) it keeps the picture inside the frame. */
export function panLimit(source: { width: number; height: number }, zoom: number, frame: Frame): { x: number; y: number } {
  const sw = Math.max(1, source.width);
  const sh = Math.max(1, source.height);
  const scale = Math.max(frame.width / sw, frame.height / sh) * zoom;
  return {
    x: Math.abs(sw * scale - frame.width) / 2 / frame.width,
    y: Math.abs(sh * scale - frame.height) / 2 / frame.height,
  };
}

/**
 * How far the picture may be slid by hand, as a fraction of the frame. Unlike panLimit it lets the picture leave the frame's edge
 * (the clip's background colour shows where it did), but never so far that less than half of the smaller of the picture and the
 * frame is still in view, so it can always be found and dragged back.
 */
export function freePanLimit(source: { width: number; height: number }, zoom: number, frame: Frame): { x: number; y: number } {
  const sw = Math.max(1, source.width);
  const sh = Math.max(1, source.height);
  const scale = Math.max(frame.width / sw, frame.height / sh) * zoom;
  return { x: Math.max(sw * scale, frame.width) / 2 / frame.width, y: Math.max(sh * scale, frame.height) / 2 / frame.height };
}

/** `pan` held inside panLimit. */
export function clampPan(pan: { x: number; y: number }, source: { width: number; height: number }, zoom: number, frame: Frame): { x: number; y: number } {
  const lim = panLimit(source, zoom, frame);
  return { x: Math.min(lim.x, Math.max(-lim.x, pan.x)), y: Math.min(lim.y, Math.max(-lim.y, pan.y)) };
}

/**
 * Where a clip's source image lands inside the frame. The source is "cover"
 * fitted, then zoomed around the centre and panned by a fraction of the frame.
 * Shared by the preview canvas and the ffmpeg export so both match exactly.
 * The pan is held inside freePanLimit: the picture may be slid past the frame's edge, and the background shows there.
 */
export function computePlacement(
  source: { width: number; height: number },
  clip: { zoom: number; pan: { x: number; y: number } },
  frame: Frame,
): Placement {
  const sw = Math.max(1, source.width);
  const sh = Math.max(1, source.height);
  const base = Math.max(frame.width / sw, frame.height / sh);
  const scale = base * clip.zoom;
  const dw = sw * scale;
  const dh = sh * scale;
  const lim = freePanLimit(source, clip.zoom, frame);
  const pan = { x: Math.min(lim.x, Math.max(-lim.x, clip.pan.x)), y: Math.min(lim.y, Math.max(-lim.y, clip.pan.y)) };
  const dx = (frame.width - dw) / 2 + pan.x * frame.width;
  const dy = (frame.height - dh) / 2 + pan.y * frame.height;
  return { scale, dw, dh, dx, dy };
}

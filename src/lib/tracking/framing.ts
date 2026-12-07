/**
 * Picks a clip zoom so a comic detected on a wide stage is framed waist-up in a
 * 9:16 reel. Pure maths, no DOM.
 *
 * At zoom 1 the clip is "cover" fitted: the source's larger dimension fills the
 * frame, so a wide 16:9 source into a 9:16 frame leaves the comic full-body.
 * We want the shoulder width to be a target fraction of the frame width, which
 * makes a waist-up comic fill about 65% of the frame height.
 */

/** Target in detector units: shoulder width = 33% of the frame width. Calibrated on real stand-up clips; the detector's shoulder width runs narrower than the clothes look, so this puts a waist-up comic at about 65% of the frame height. */
export const WAIST_UP_SHOULDERS = 0.33;
/** Never enlarge the source more than 2.5 output pixels per source pixel, so the picture stays sharp enough. */
export const MAX_UPSCALE = 2.5;
/** The editor's largest allowed clip zoom. */
export const ZOOM_LIMIT = 4;
/** The head (eyes) sits 30% of the frame height from the top: top third, a little headroom. */
export const WAIST_UP_HEAD_Y = 0.3;
/** A shoulder width is about 2.6 face widths; used to turn a face-box width into a shoulder-width equivalent. */
export const FACE_TO_SHOULDERS = 2.6;
/** A high percentile of the detected size, so moments when the comic is side-on do not shrink it. */
export const SIZE_PERCENTILE = 0.8;

export type ReelFraming = "waist" | "full" | "wide";
export interface FramingPreset { target: number; headY: number }
export const FRAMING_PRESETS: Record<ReelFraming, FramingPreset> = {
  waist: { target: WAIST_UP_SHOULDERS, headY: WAIST_UP_HEAD_Y }, // today's default
  full: { target: 0.2, headY: 0.25 },   // whole body, for physical bits
  wide: { target: 0.01, headY: 0.5 },   // no extra zoom: zoom stays at 1 (cover fit), subject centred as before
};

export interface Size {
  width: number;
  height: number;
}

export interface WaistUp {
  zoom: number;
  wanted: number;
  capped: boolean;
}

/**
 * Median of the finite values that are > 0; null when there are none. For an
 * even count, the mean of the two middle values.
 */
export function medianSize(samples: { size: number }[]): number | null {
  const vals = samples
    .map((s) => s.size)
    .filter((v) => Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);
  if (vals.length === 0) return null;
  const mid = Math.floor(vals.length / 2);
  if (vals.length % 2 === 1) return vals[mid];
  return (vals[mid - 1] + vals[mid]) / 2;
}

/**
 * Percentile of the finite values that are > 0; null when there are none.
 * Sorts ascending, clamps p to 0..1, and linearly interpolates at position
 * p * (n - 1).
 */
export function percentileSize(samples: { size: number }[], p: number): number | null {
  const vals = samples
    .map((s) => s.size)
    .filter((v) => Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);
  if (vals.length === 0) return null;
  const clamped = Math.min(1, Math.max(0, p));
  const pos = clamped * (vals.length - 1);
  const lower = Math.floor(pos);
  const upper = Math.ceil(pos);
  const frac = pos - lower;
  return vals[lower] + frac * (vals[upper] - vals[lower]);
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * Picks a zoom so the comic is framed waist-up.
 *
 * `size` is the comic's shoulder width as a fraction of the SOURCE width (0..1),
 * `source` is the video's pixel size, `frame` the output size in pixels
 * (for example 1080x1920), `target` defaults to WAIST_UP_SHOULDERS.
 */
export function waistUpZoom(input: { size: number | null; source: Size; frame: Size; target?: number }): WaistUp {
  const { size, source, frame } = input;
  const target = input.target ?? WAIST_UP_SHOULDERS;

  const valid =
    size !== null &&
    Number.isFinite(size) &&
    size > 0 &&
    source.width > 0 &&
    source.height > 0 &&
    frame.width > 0 &&
    frame.height > 0;
  if (!valid) return { zoom: 1, wanted: 1, capped: false };

  // Output pixels per source pixel at zoom 1.
  const coverScale = Math.max(frame.width / source.width, frame.height / source.height);
  // Shoulder width as a fraction of the frame width at zoom 1.
  const shoulderAtOne = (size * source.width * coverScale) / frame.width;
  const wanted = target / shoulderAtOne;
  const sharpCap = MAX_UPSCALE / coverScale;

  let zoom = Math.min(wanted, sharpCap, ZOOM_LIMIT);
  if (zoom < 1) zoom = 1; // never zoom out
  zoom = round2(zoom);

  const capped = wanted > zoom + 0.05; // the target could not be reached because of the sharpness or editor limit
  return { zoom, wanted: round2(wanted), capped };
}

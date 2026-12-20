/**
 * Warm/cool correction as plain red and blue gains, so the preview shader and the
 * export's `colorchannelmixer` use the same numbers. -1 is coolest, 1 warmest.
 */
export function warmthGains(warmth: number | undefined): { r: number; g: number; b: number } {
  const w = Math.max(-1, Math.min(1, warmth || 0));
  return { r: 1 + 0.25 * w, g: 1, b: 1 - 0.25 * w };
}

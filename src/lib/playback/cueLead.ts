/** Extra start the next piece gets for the time a video element needs to begin playing (seconds). */
export const START_LAG = 0.05;
/** The most a piece is ever started ahead (seconds). */
export const MAX_LEAD = 0.25;

/**
 * How far into the next piece (seconds on the timeline) the preview should start it, so the picture
 * catches up with the music instead of the music being pulled back.
 * musicAhead: seconds the music is ahead of the picture (negative when behind), null when there is
 * no music to follow. pieceLength: the next piece's length on the timeline.
 */
export function cueLead(musicAhead: number | null, pieceLength: number): number {
  if (musicAhead === null || !Number.isFinite(musicAhead)) {
    return 0;
  }
  if (!Number.isFinite(pieceLength) || pieceLength <= 0) {
    return 0;
  }
  const raw = musicAhead + START_LAG;
  const upper = Math.min(MAX_LEAD, pieceLength / 4);
  return Math.min(Math.max(raw, 0), upper);
}

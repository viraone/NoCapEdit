export function trackStart(track: { startAt?: number }): number {
  if (typeof track.startAt === "number" && Number.isFinite(track.startAt) && track.startAt > 0) {
    return track.startAt;
  }
  return 0;
}

export function trackClock(
  track: { startAt?: number },
  t: number,
  projectDuration: number
): { time: number; duration: number } | null {
  const start = trackStart(track);
  if (t < start) return null;
  return {
    time: t - start,
    duration: Math.max(0, projectDuration - start),
  };
}

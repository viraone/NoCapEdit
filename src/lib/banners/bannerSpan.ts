/**
 * Finds the contiguous span of visible banner samples containing an anchor time.
 */

export interface BannerSpanSample {
  time: number;
  present: boolean;
}

export function findVisibleSpan(
  samples: BannerSpanSample[],
  anchorTime: number
): { start: number; end: number } | null {
  if (samples.length === 0) {
    return null;
  }

  const sorted = [...samples].sort((a, b) => a.time - b.time);

  const runs: { start: number; end: number }[] = [];
  let currentRun: { start: number; end: number } | null = null;

  for (const sample of sorted) {
    if (sample.present) {
      if (currentRun === null) {
        currentRun = { start: sample.time, end: sample.time };
      } else {
        currentRun.end = sample.time;
      }
    } else {
      if (currentRun !== null) {
        runs.push(currentRun);
        currentRun = null;
      }
    }
  }

  if (currentRun !== null) {
    runs.push(currentRun);
  }

  for (const run of runs) {
    if (anchorTime >= run.start - 0.05 && anchorTime <= run.end + 0.05) {
      return run;
    }
  }

  return null;
}

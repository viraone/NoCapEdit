import type { Range } from "@/lib/chat/transcriptCuts";

export interface PreviewPlan {
  start: number;
  end: number;
  skips: Range[];
}

export function previewPlan(
  cuts: Range[],
  videoLength: number,
  lead = 1.5,
  tail = 1.5,
  maxLength = 20
): PreviewPlan | null {
  if (cuts.length === 0) return null;

  const first = cuts[0];
  const last = cuts[cuts.length - 1];

  const start = Math.max(0, first.from - lead);
  let end = Math.min(videoLength, last.to + tail);

  const windowCuts = cuts.filter((c) => c.from < end);
  const totalCut = windowCuts.reduce((sum, c) => sum + (Math.min(c.to, end) - c.from), 0);

  if (end - start > maxLength + totalCut) {
    // Shorten the window: keep it starting at `start` and set end so that the played
    // (non-skipped) time is at most maxLength.
    let newEnd = start + maxLength;
    // Iteratively account for cuts that fall within the new window.
    for (let iter = 0; iter < cuts.length + 1; iter++) {
      const cutsInWindow = cuts.filter((c) => c.from < newEnd);
      const cutLen = cutsInWindow.reduce((sum, c) => sum + (Math.min(c.to, newEnd) - c.from), 0);
      const played = newEnd - start - cutLen;
      if (played <= maxLength) break;
      newEnd += played - maxLength;
    }
    end = Math.min(videoLength, newEnd);
  }

  const skips = cuts
    .filter((c) => c.from < end)
    .map((c) => ({ from: c.from, to: Math.min(c.to, end) }));

  return { start, end, skips };
}

export function skipTarget(t: number, skips: Range[]): number | null {
  for (const s of skips) {
    if (s.from <= t && t < s.to) {
      return s.to;
    }
  }
  return null;
}

export function playedSeconds(plan: PreviewPlan): number {
  const cutLen = plan.skips.reduce((sum, s) => sum + (s.to - s.from), 0);
  return plan.end - plan.start - cutLen;
}

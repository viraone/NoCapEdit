import { snapToGap } from "@/lib/coach/quietGaps";
import type { Span } from "@/lib/coach/editPiece";

export function mapBars(levels: ArrayLike<number>, count: number): number[] {
  const result: number[] = [];
  if (count <= 0) {
    return result;
  }

  let maxLevel = 0;
  for (let i = 0; i < levels.length; i++) {
    if (levels[i] > maxLevel) {
      maxLevel = levels[i];
    }
  }

  if (maxLevel === 0 || levels.length === 0) {
    for (let i = 0; i < count; i++) {
      result.push(0);
    }
    return result;
  }

  const bucketSize = levels.length / count;
  for (let i = 0; i < count; i++) {
    const startIdx = Math.floor(i * bucketSize);
    const endIdx = Math.floor((i + 1) * bucketSize);
    let bucketMax = 0;
    for (let j = startIdx; j < endIdx; j++) {
      if (levels[j] > bucketMax) {
        bucketMax = levels[j];
      }
    }
    result.push(bucketMax / maxLevel);
  }

  return result;
}

export function barOwner(spans: Span[], from: number, to: number): { index: number; cut: boolean } | null {
  const mid = (from + to) / 2;
  for (let i = 0; i < spans.length; i++) {
    const span = spans[i];
    if (span.start <= mid && mid < span.end) {
      let isCut = false;
      if (span.cuts) {
        for (const cut of span.cuts) {
          if (cut.start <= mid && mid < cut.end) {
            isCut = true;
            break;
          }
        }
      }
      return { index: i, cut: isCut };
    }
  }
  return null;
}

export function dragEdge(
  spans: Span[],
  index: number,
  edge: "start" | "end",
  time: number,
  videoSeconds: number,
  gaps: { start: number; end: number }[]
): Span[] {
  const newSpans = spans.map((s) => ({ ...s }));
  const span = newSpans[index];
  const t = snapToGap(time, gaps, 0.25);

  if (edge === "start") {
    let lowerBound = 0;
    for (let i = 0; i < spans.length; i++) {
      if (i === index) continue;
      const other = spans[i];
      if (other.end <= span.start) {
        if (other.end > lowerBound) {
          lowerBound = other.end;
        }
      }
    }
    const upperBound = span.end - 0.5;
    let newStart = t;
    if (newStart < lowerBound) newStart = lowerBound;
    if (newStart > upperBound) newStart = upperBound;
    newStart = Math.round(newStart * 100) / 100;
    span.start = newStart;
  } else {
    let upperBound = videoSeconds;
    for (let i = 0; i < spans.length; i++) {
      if (i === index) continue;
      const other = spans[i];
      if (other.start >= span.end) {
        if (other.start < upperBound) {
          upperBound = other.start;
        }
      }
    }
    const lowerBound = span.start + 0.5;
    let newEnd = t;
    if (newEnd < lowerBound) newEnd = lowerBound;
    if (newEnd > upperBound) newEnd = upperBound;
    newEnd = Math.round(newEnd * 100) / 100;
    span.end = newEnd;
  }

  if (span.cuts && span.cuts.length > 0) {
    const clippedCuts = span.cuts
      .map((cut) => {
        const start = Math.max(cut.start, span.start);
        const end = Math.min(cut.end, span.end);
        if (start < end) {
          return { start, end };
        }
        return null;
      })
      .filter((c): c is { start: number; end: number } => c !== null);

    if (clippedCuts.length > 0) {
      span.cuts = clippedCuts;
    } else {
      delete span.cuts;
    }
  }

  return newSpans;
}

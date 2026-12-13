export function quietGaps(
  levels: ArrayLike<number>,
  perSecond: number,
  offset: number
): { start: number; end: number }[] {
  const n = levels.length;
  if (n === 0) return [];

  const sm: number[] = new Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    let count = 0;
    for (let j = i - 2; j <= i + 2; j++) {
      if (j >= 0 && j < n) {
        sum += levels[j];
        count++;
      }
    }
    sm[i] = sum / count;
  }

  const half = Math.round(1.5 * perSecond);
  const quiet: boolean[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const loIdx = Math.max(0, i - half);
    const hiIdx = Math.min(n - 1, i + half);
    const window: number[] = [];
    for (let j = loIdx; j <= hiIdx; j++) {
      window.push(sm[j]);
    }
    window.sort((a, b) => a - b);
    const len = window.length;
    const lo = window[Math.floor(len * 0.05)];
    const hi = window[Math.floor(len * 0.9)];
    quiet[i] = sm[i] <= lo + 0.22 * (hi - lo) && hi - lo > 8;
  }

  const minSamples = Math.ceil(0.2 * perSecond);
  const gaps: { start: number; end: number }[] = [];
  let runStart = -1;
  for (let i = 0; i < n; i++) {
    if (quiet[i]) {
      if (runStart === -1) runStart = i;
    } else {
      if (runStart !== -1) {
        const runLen = i - runStart;
        if (runLen >= minSamples) {
          gaps.push({
            start: offset + runStart / perSecond,
            end: offset + (i) / perSecond,
          });
        }
        runStart = -1;
      }
    }
  }
  if (runStart !== -1) {
    const runLen = n - runStart;
    if (runLen >= minSamples) {
      gaps.push({
        start: offset + runStart / perSecond,
        end: offset + (n) / perSecond,
      });
    }
  }

  return gaps;
}

export function snapToGap(
  t: number,
  gaps: { start: number; end: number }[],
  within: number
): number {
  let bestMid: number | null = null;
  let bestDist = Infinity;
  for (const g of gaps) {
    const mid = (g.start + g.end) / 2;
    const dist = Math.abs(mid - t);
    if (dist < bestDist) {
      bestDist = dist;
      bestMid = mid;
    }
  }
  if (bestMid !== null && bestDist <= within) {
    return bestMid;
  }
  return t;
}

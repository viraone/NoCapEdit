export function heardMarks(
  written: string[],
  heard: string
): { before: string[][]; changed: (string | null)[]; tail: string[] } {
  const before: string[][] = written.map(() => []);
  const changed: (string | null)[] = written.map(() => null);
  const tail: string[] = [];

  const normalize = (s: string): string =>
    s.toLowerCase().replace(/[^a-z0-9']/g, "");

  const heardWords = heard.split(/\s+/).filter((w) => w.length > 0);
  const normalizedHeard = heardWords.map(normalize);
  const normalizedWritten = written.map(normalize);

  // 1. Find the longest common subsequence as a list of matched pairs
  const m = written.length;
  const n = heardWords.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array(n + 1).fill(0)
  );

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (normalizedWritten[i - 1] === normalizedHeard[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const pairs: [number, number][] = [];
  let i = m;
  let j = n;
  while (i > 0 && j > 0) {
    if (normalizedWritten[i - 1] === normalizedHeard[j - 1]) {
      pairs.push([i - 1, j - 1]);
      i--;
      j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }
  pairs.reverse();

  // 2. Walk the gaps
  const matchedWritten = new Set(pairs.map((p) => p[0]));
  const matchedHeard = new Set(pairs.map((p) => p[1]));

  const gapBoundaries: { wStart: number; wEnd: number; hStart: number; hEnd: number; closingPairIndex: number | null }[] = [];

  let prevW = -1;
  let prevH = -1;

  for (let k = 0; k <= pairs.length; k++) {
    let currW: number;
    let currH: number;
    let closingPairIndex: number | null = null;

    if (k < pairs.length) {
      currW = pairs[k][0];
      currH = pairs[k][1];
      closingPairIndex = k;
    } else {
      currW = m;
      currH = n;
    }

    const wStart = prevW + 1;
    const wEnd = currW; // exclusive
    const hStart = prevH + 1;
    const hEnd = currH; // exclusive

    gapBoundaries.push({
      wStart,
      wEnd,
      hStart,
      hEnd,
      closingPairIndex,
    });

    if (k < pairs.length) {
      prevW = currW;
      prevH = currH;
    }
  }

  for (const gap of gapBoundaries) {
    const W: number[] = [];
    for (let idx = gap.wStart; idx < gap.wEnd; idx++) {
      if (!matchedWritten.has(idx)) {
        W.push(idx);
      }
    }

    const H: string[] = [];
    for (let idx = gap.hStart; idx < gap.hEnd; idx++) {
      if (!matchedHeard.has(idx)) {
        H.push(heardWords[idx]);
      }
    }

    // 3. Apply rules
    if (W.length === 1 && H.length === 1) {
      changed[W[0]] = H[0];
    } else if (H.length > 0) {
      if (W.length > 0) {
        before[W[0]].push(...H);
      } else if (gap.closingPairIndex !== null) {
        const closingWrittenIndex = pairs[gap.closingPairIndex][0];
        before[closingWrittenIndex].push(...H);
      } else {
        tail.push(...H);
      }
    }
  }

  return { before, changed, tail };
}

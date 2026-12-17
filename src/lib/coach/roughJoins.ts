export type PeakLike = { peaks: ArrayLike<number>; perSecond: number };

export type JoinPiece = {
  id: string;
  assetId: string;
  start: number;
  end: number;
  inPoint: number;
  outPoint: number;
  speed: number;
};

export type JoinCue = {
  id: string;
  start: number;
  end: number;
  text: string;
};

export type JoinIssue =
  | { kind: "tight-start"; clipId: string; early: number }
  | { kind: "tight-end"; clipId: string; later: number }
  | { kind: "tiny-captions"; groups: string[][] }
  | { kind: "picture-jump"; clipId: string; diff: number };

export type JoinReport = {
  join: number;
  at: number;
  issues: JoinIssue[];
};

const LOUD = 90;
const QUIET = 60;
const STEP = 0.02;
const LEAD_WANT = 0.2;
const TAIL_WANT = 0.15;
const MIN_CHANGE = 0.06;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter((s) => s.length > 0).length;
}

function maxPeak(p: PeakLike, t0: number, t1: number): number {
  const start = Math.max(0, Math.floor(t0 * p.perSecond));
  const end = Math.min(p.peaks.length - 1, Math.ceil(t1 * p.perSecond) - 1);
  let m = 0;
  for (let i = start; i <= end; i++) {
    if (p.peaks[i] > m) m = p.peaks[i];
  }
  return m;
}

function tightStartIssue(b: JoinPiece, peaks: PeakLike): JoinIssue | null {
  const t = b.inPoint;
  if (maxPeak(peaks, t, t + 0.1) < LOUD) return null;
  let k = 0;
  while (
    k * STEP < LEAD_WANT &&
    t - (k + 1) * STEP >= 0 &&
    maxPeak(peaks, t - (k + 1) * STEP, t - k * STEP) <= QUIET
  ) {
    k++;
  }
  const d = round2(k * STEP);
  if (d >= MIN_CHANGE) return { kind: "tight-start", clipId: b.id, early: d };
  return null;
}

function tightEndIssue(a: JoinPiece, peaks: PeakLike): JoinIssue | null {
  const t = a.outPoint;
  if (maxPeak(peaks, t - 0.1, t) < LOUD) return null;
  let k = 0;
  while (
    k * STEP < TAIL_WANT &&
    maxPeak(peaks, t + k * STEP, t + (k + 1) * STEP) <= QUIET &&
    t + (k + 1) * STEP <= peaks.peaks.length / peaks.perSecond
  ) {
    k++;
  }
  const d = round2(k * STEP);
  if (d >= MIN_CHANGE) return { kind: "tight-end", clipId: a.id, later: d };
  return null;
}

function tinyCaptionsIssue(cues: JoinCue[], at: number): JoinIssue | null {
  const windowStart = at - 1;
  const windowEnd = at + 4;

  const windowCues = cues
    .filter((c) => c.start < windowEnd && c.end > windowStart)
    .sort((a, b) => a.start - b.start);

  const isTiny = (c: JoinCue) => wordCount(c.text) <= 2;

  const runs: JoinCue[][] = [];
  let currentRun: JoinCue[] = [];
  for (const c of windowCues) {
    if (!isTiny(c)) {
      if (currentRun.length >= 2) runs.push(currentRun);
      currentRun = [];
      continue;
    }
    if (currentRun.length === 0) {
      currentRun.push(c);
    } else {
      const prev = currentRun[currentRun.length - 1];
      if (c.start - prev.end <= 0.3) {
        currentRun.push(c);
      } else {
        if (currentRun.length >= 2) runs.push(currentRun);
        currentRun = [c];
      }
    }
  }
  if (currentRun.length >= 2) runs.push(currentRun);

  const groups: string[][] = [];
  for (const run of runs) {
    let group: JoinCue[] = [];
    let groupWords = 0;
    for (const c of run) {
      const cw = wordCount(c.text);
      const newWords = groupWords + cw;
      const newDuration = group.length === 0 ? 0 : c.end - group[0].start;
      if (
        group.length > 0 &&
        (newWords > 6 || newDuration > 2.5)
      ) {
        if (group.length >= 2) groups.push(group.map((g) => g.id));
        group = [c];
        groupWords = cw;
      } else {
        group.push(c);
        groupWords = newWords;
      }
      if (groupWords >= 4 || (group.length > 0 && group[group.length - 1].end - group[0].start >= 1.8)) {
        if (group.length >= 2) groups.push(group.map((g) => g.id));
        group = [];
        groupWords = 0;
      }
    }
    if (group.length >= 2) groups.push(group.map((g) => g.id));
  }

  if (groups.length > 0) {
    return { kind: "tiny-captions", groups };
  }
  return null;
}

export function findRoughJoins(
  assetId: string,
  pieces: JoinPiece[],
  peaks: PeakLike | null,
  cues: JoinCue[]
): JoinReport[] {
  const reports: JoinReport[] = [];

  for (let join = 1; join < pieces.length; join++) {
    const a = pieces[join - 1];
    const b = pieces[join];
    const at = b.start;
    const issues: JoinIssue[] = [];

    if (peaks) {
      if (a.assetId === assetId && a.speed === 1) {
        const te = tightEndIssue(a, peaks);
        if (te) issues.push(te);
      }
      if (b.assetId === assetId && b.speed === 1) {
        const ts = tightStartIssue(b, peaks);
        if (ts) issues.push(ts);
      }
    }

    const tc = tinyCaptionsIssue(cues, at);
    if (tc) issues.push(tc);

    if (issues.length > 0) {
      reports.push({ join, at, issues });
    }
  }

  return reports;
}

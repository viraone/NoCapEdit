import type { ClipSound, LineUp } from "./types";

const TARGET_RATE = 2000;
const BLOCK = 8;
const SCORE_THRESHOLD = 12;

function decimate(samples: Float32Array): Float64Array {
  const outLen = Math.floor(samples.length / BLOCK);
  const out = new Float64Array(outLen);
  for (let i = 0; i < outLen; i++) {
    let sum = 0;
    for (let j = 0; j < BLOCK; j++) sum += samples[i * BLOCK + j];
    out[i] = sum / BLOCK;
  }
  return out;
}

function fft(re: Float64Array, im: Float64Array, inverse: boolean): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i]; re[i] = re[j]; re[j] = tr;
      const ti = im[i]; im[i] = im[j]; im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (inverse ? 2 : -2) * Math.PI / len;
    const wRe = Math.cos(ang);
    const wIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let curRe = 1, curIm = 0;
      for (let k = 0; k < len / 2; k++) {
        const evenRe = re[i + k];
        const evenIm = im[i + k];
        const oddRe = re[i + k + len / 2] * curRe - im[i + k + len / 2] * curIm;
        const oddIm = re[i + k + len / 2] * curIm + im[i + k + len / 2] * curRe;
        re[i + k] = evenRe + oddRe;
        im[i + k] = evenIm + oddIm;
        re[i + k + len / 2] = evenRe - oddRe;
        im[i + k + len / 2] = evenIm - oddIm;
        const nextRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nextRe;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }
}

function gccPhat(a: Float64Array, b: Float64Array): { offset: number; score: number } {
  const lenA = a.length;
  const lenB = b.length;
  const minLen = Math.min(lenA, lenB);
  if (minLen === 0) return { offset: 0, score: 0 };

  let n = 1;
  while (n < lenA + lenB) n <<= 1;

  const reA = new Float64Array(n);
  const imA = new Float64Array(n);
  const reB = new Float64Array(n);
  const imB = new Float64Array(n);
  for (let i = 0; i < lenA; i++) reA[i] = a[i];
  for (let i = 0; i < lenB; i++) reB[i] = b[i];

  fft(reA, imA, false);
  fft(reB, imB, false);

  const crossRe = new Float64Array(n);
  const crossIm = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const mag = Math.sqrt(reA[i] * reA[i] + imA[i] * imA[i]) * Math.sqrt(reB[i] * reB[i] + imB[i] * imB[i]);
    if (mag > 1e-12) {
      const pr = reA[i] * reB[i] + imA[i] * imB[i];
      const pi = imA[i] * reB[i] - reA[i] * imB[i];
      crossRe[i] = pr / mag;
      crossIm[i] = pi / mag;
    }
  }

  fft(crossRe, crossIm, true);

  let peakIdx = 0;
  let peakVal = -Infinity;
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    const v = crossRe[i];
    sumSq += v * v;
    if (v > peakVal) { peakVal = v; peakIdx = i; }
  }
  const rms = Math.sqrt(sumSq / n);
  if (rms < 1e-12) return { offset: 0, score: 0 };
  const score = peakVal / rms;
  const lag = peakIdx > n / 2 ? peakIdx - n : peakIdx;
  return { offset: lag / TARGET_RATE, score };
}

export async function lineUp(
  clips: ClipSound[],
  onProgress?: (done: number, total: number) => void
): Promise<LineUp> {
  if (clips.length === 0) return { referenceId: "", offsets: {}, unmatched: [] };

  const decimated = clips.map((c) => decimate(c.samples));

  const total = (clips.length * (clips.length - 1)) / 2;
  let done = 0;

  const matchCount = new Array(clips.length).fill(0);
  const pairOffsets: Record<string, number> = {};

  for (let i = 0; i < clips.length; i++) {
    for (let j = i + 1; j < clips.length; j++) {
      const { offset, score } = gccPhat(decimated[i], decimated[j]);
      if (score >= SCORE_THRESHOLD) {
        matchCount[i]++;
        matchCount[j]++;
        pairOffsets[`${i}:${j}`] = offset;
      }
      done++;
      if (onProgress) onProgress(done, total);
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  let refIdx = 0;
  for (let i = 1; i < clips.length; i++) {
    if (matchCount[i] > matchCount[refIdx]) refIdx = i;
  }

  const referenceId = clips[refIdx].id;
  const offsets: Record<string, number> = { [referenceId]: 0 };
  const matched = new Set<number>([refIdx]);

  for (let i = 0; i < clips.length; i++) {
    if (i === refIdx) continue;
    const key = i < refIdx ? `${i}:${refIdx}` : `${refIdx}:${i}`;
    const off = pairOffsets[key];
    if (off !== undefined) {
      const raw = i < refIdx ? -off : off;
      offsets[clips[i].id] = raw;
      matched.add(i);
    }
  }

  const unmatched = clips.filter((_, idx) => !matched.has(idx)).map((c) => c.id);

  return { referenceId, offsets, unmatched };
}

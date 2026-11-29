export interface Level {
  db: number;
  peak: number;
}

export function gatedLevel(samples: Float32Array, sampleRate: number): Level | null {
  const windowSize = Math.max(1, Math.round(sampleRate * 0.4));
  const threshold = 10 ** (-45 / 10);
  const meanSquares: number[] = [];
  let peak = 0;

  for (let i = 0; i < samples.length; i++) {
    const abs = Math.abs(samples[i]);
    if (abs > peak) peak = abs;
  }

  for (let start = 0; start < samples.length; start += windowSize) {
    const end = Math.min(start + windowSize, samples.length);
    let sum = 0;
    for (let i = start; i < end; i++) {
      sum += samples[i] * samples[i];
    }
    const ms = sum / (end - start);
    if (ms >= threshold) {
      meanSquares.push(ms);
    }
  }

  if (meanSquares.length === 0) return null;

  const avg = meanSquares.reduce((a, b) => a + b, 0) / meanSquares.length;
  const db = 10 * Math.log10(avg);
  return { db, peak };
}

export function evenGains(levels: (Level | null)[]): number[] {
  const nonNull = levels.filter((l): l is Level => l !== null);
  if (nonNull.length === 0) return levels.map(() => 1);

  const dbs = nonNull.map((l) => l.db).sort((a, b) => a - b);
  let median: number;
  if (dbs.length % 2 === 1) {
    median = dbs[(dbs.length - 1) / 2];
  } else {
    median = (dbs[dbs.length / 2 - 1] + dbs[dbs.length / 2]) / 2;
  }

  const reach = (l: Level): number =>
    l.db + 20 * Math.log10(Math.min(2, 0.98 / Math.max(l.peak, 1e-6)));

  const reaches = nonNull.map(reach);
  const target = Math.min(median, ...reaches);

  return levels.map((l) => {
    if (l === null) return 1;
    const raw = 10 ** ((target - l.db) / 20);
    return Math.min(2, Math.max(0.35, raw));
  });
}

export interface Span {
  start: number;
  end: number;
}

export function duckGain(
  t: number,
  loud: Span[],
  low: number,
  high: number,
  ramp: number,
): number {
  let d = Infinity;
  for (const span of loud) {
    let dist: number;
    if (t >= span.start && t <= span.end) {
      dist = 0;
    } else if (t < span.start) {
      dist = span.start - t;
    } else {
      dist = t - span.end;
    }
    if (dist < d) d = dist;
  }

  if (d >= ramp) return low;
  return high + (low - high) * (d / ramp);
}

export function musicBed(
  music: Float32Array[],
  sampleRate: number,
  seconds: number,
  loud: Span[],
): [Float32Array, Float32Array] {
  const total = Math.round(seconds * sampleRate);
  const left = new Float32Array(total);
  const right = new Float32Array(total);

  const leftSrc = music[0];
  const rightSrc = music[1] ?? music[0];
  if (!leftSrc || leftSrc.length === 0) {
    return [left, right];
  }

  const level = gatedLevel(leftSrc, sampleRate);
  if (!level) return [left, right];

  const scaleLow = 10 ** ((-32 - level.db) / 20);
  const scaleHigh = 10 ** ((-19 - level.db) / 20);

  for (let i = 0; i < total; i++) {
    const t = i / sampleRate;
    const g = duckGain(t, loud, scaleLow, scaleHigh, 0.5);
    let fade = Math.min(1, t / 0.2, (seconds - t) / 1.5);
    if (fade < 0) fade = 0;
    const out = leftSrc[i % leftSrc.length] * g * fade;
    left[i] = Math.min(0.98, Math.max(-0.98, out));
    const outR = rightSrc[i % rightSrc.length] * g * fade;
    right[i] = Math.min(0.98, Math.max(-0.98, outR));
  }

  return [left, right];
}

export function encodeStereoWav(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
): Blob {
  const n = Math.min(left.length, right.length);
  const dataSize = n * 4;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < n; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    offset += 2;
    view.setInt16(offset, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export type Rgb = [number, number, number];

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface Strip {
  sy: number;
  sh: number;
  dy: number;
  dh: number;
}

export function needsStoryFit(
  width: number,
  height: number,
  targetW: number,
  targetH: number,
): boolean {
  return Math.abs((width / height) / (targetW / targetH) - 1) > 0.03;
}

export function flatBackground(p: Pixels): Rgb | null {
  const samples: Rgb[] = [];
  const { data, width, height } = p;

  const push = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    samples.push([data[i], data[i + 1], data[i + 2]]);
  };

  for (let x = 0; x < width; x++) {
    push(x, 1);
    push(x, height - 2);
  }
  for (let y = 0; y < height; y++) {
    push(1, y);
    push(width - 2, y);
  }

  const n = samples.length;
  if (n === 0) return null;

  const rs = samples.map((s) => s[0]).sort((a, b) => a - b);
  const gs = samples.map((s) => s[1]).sort((a, b) => a - b);
  const bs = samples.map((s) => s[2]).sort((a, b) => a - b);
  const mid = Math.floor(n / 2);
  const colour: Rgb = [rs[mid], gs[mid], bs[mid]];

  let matches = 0;
  for (const s of samples) {
    const d = Math.abs(s[0] - colour[0]) + Math.abs(s[1] - colour[1]) + Math.abs(s[2] - colour[2]);
    if (d <= 40) matches++;
  }

  return matches / n >= 0.9 ? colour : null;
}

export function bandColour(p: Pixels): Rgb {
  const { data, width, height } = p;
  const n = width * height;
  if (n === 0) return [0, 0, 0];

  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < n; i++) {
    r += data[i * 4];
    g += data[i * 4 + 1];
    b += data[i * 4 + 2];
  }

  return [
    Math.round((r / n) * 0.55),
    Math.round((g / n) * 0.55),
    Math.round((b / n) * 0.55),
  ];
}

export function blankRuns(p: Pixels, bg: Rgb): Array<[number, number]> {
  const { data, width, height } = p;
  const runs: Array<[number, number]> = [];
  let start = -1;

  for (let y = 0; y < height; y++) {
    let blank = true;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const d =
        Math.abs(data[i] - bg[0]) +
        Math.abs(data[i + 1] - bg[1]) +
        Math.abs(data[i + 2] - bg[2]);
      if (d > 60) {
        blank = false;
        break;
      }
    }
    if (blank) {
      if (start === -1) start = y;
    } else {
      if (start !== -1) {
        runs.push([start, y - 1]);
        start = -1;
      }
    }
  }
  if (start !== -1) runs.push([start, height - 1]);

  return runs;
}

export function chooseCuts(
  runs: Array<[number, number]>,
  height: number,
): Array<{ row: number; size: number }> {
  const minSize = Math.max(3, Math.round(height * 0.004));
  const candidates = runs
    .filter(([first, last]) => {
      const size = last - first + 1;
      return size >= minSize && first > 0 && last < height - 1;
    })
    .map(([first, last]) => ({
      row: Math.round((first + last) / 2),
      size: last - first + 1,
    }));

  candidates.sort((a, b) => {
    if (b.size !== a.size) return b.size - a.size;
    return a.row - b.row;
  });

  const minBlock = Math.round(height * 0.09);
  const accepted: Array<{ row: number; size: number }> = [];

  for (const c of candidates) {
    if (c.row < minBlock) continue;
    if (height - c.row < minBlock) continue;
    if (accepted.some((o) => Math.abs(c.row - o.row) < minBlock)) continue;
    accepted.push(c);
  }

  accepted.sort((a, b) => a.row - b.row);
  return accepted;
}

export function layoutStrips(
  srcW: number,
  srcH: number,
  cuts: Array<{ row: number; size: number }>,
  targetW: number,
  targetH: number,
): { dx: number; dw: number; strips: Strip[] } {
  const k = Math.min(targetW / srcW, targetH / srcH);
  const dw = Math.round(srcW * k);
  const dx = Math.round((targetW - dw) / 2);
  const contentH = Math.round(srcH * k);

  const safeTop = Math.round(targetH * 0.13);
  const safeBottom = Math.round(targetH * 0.14);
  const spare = Math.max(0, targetH - safeTop - safeBottom - contentH);

  const sumOfSqrtSizes = cuts.reduce((acc, c) => acc + Math.sqrt(c.size), 0);
  const extras = cuts.map((c) =>
    cuts.length === 0
      ? 0
      : Math.min(
          Math.round(targetH * 0.07),
          Math.floor((spare * Math.sqrt(c.size)) / sumOfSqrtSizes),
        ),
  );

  const total = contentH + extras.reduce((a, b) => a + b, 0);

  let top: number;
  if (spare > 0) {
    top = safeTop + Math.floor((targetH - safeTop - safeBottom - total) / 2);
  } else {
    top = Math.floor((targetH - total) / 2);
  }

  const boundaries = [0, ...cuts.map((c) => c.row), srcH];
  const strips: Strip[] = [];

  for (let i = 0; i < boundaries.length - 1; i++) {
    const a = boundaries[i];
    const b = boundaries[i + 1];
    let extraBefore = 0;
    for (let j = 0; j < i; j++) extraBefore += extras[j];
    strips.push({
      sy: a,
      sh: b - a,
      dy: top + Math.round(a * k) + extraBefore,
      dh: Math.round(b * k) - Math.round(a * k),
    });
  }

  return { dx, dw, strips };
}

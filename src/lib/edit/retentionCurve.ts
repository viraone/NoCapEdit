export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Drop {
  from: number;
  to: number;
  lost: number;
}

export function traceCurve(
  img: { data: Uint8ClampedArray; width: number; height: number },
  box: Box
): Point[] {
  const points: Point[] = [];
  const { data, width, height } = img;

  const startX = Math.max(0, Math.floor(box.x));
  const endX = Math.min(width - 1, Math.floor(box.x + box.w - 1));
  const startY = Math.max(0, Math.floor(box.y));
  const endY = Math.min(height - 1, Math.floor(box.y + box.h - 1));

  if (startX > endX || startY > endY) {
    return points;
  }

  const boxWidth = box.w;
  const boxHeight = box.h;

  for (let col = startX; col <= endX; col++) {
    let maxStrength = 0;
    let topRow = -1;

    // First pass: find max strength in column
    for (let row = startY; row <= endY; row++) {
      const idx = (row * width + col) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const strength = Math.max(r, g, b) - Math.min(r, g, b);
      if (strength > maxStrength) {
        maxStrength = strength;
      }
    }

    if (maxStrength < 60) {
      continue;
    }

    const threshold = maxStrength * 0.8;

    // Second pass: find topmost pixel with strength >= threshold
    for (let row = startY; row <= endY; row++) {
      const idx = (row * width + col) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const strength = Math.max(r, g, b) - Math.min(r, g, b);
      if (strength >= threshold) {
        topRow = row;
        break;
      }
    }

    if (topRow === -1) {
      continue;
    }

    const x = (col - box.x) / (boxWidth - 1);
    const y = 1 - (topRow - box.y) / (boxHeight - 1);

    points.push({ x, y });
  }

  return points;
}

function interpolateY(points: Point[], x: number): number {
  if (points.length === 0) {
    return 0;
  }
  if (points.length === 1) {
    return points[0].y;
  }

  // Points are sorted by x because we iterate columns left to right
  if (x <= points[0].x) {
    return points[0].y;
  }
  if (x >= points[points.length - 1].x) {
    return points[points.length - 1].y;
  }

  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    if (x >= p1.x && x <= p2.x) {
      const dx = p2.x - p1.x;
      if (dx === 0) {
        return p1.y;
      }
      const t = (x - p1.x) / dx;
      return p1.y + t * (p2.y - p1.y);
    }
  }

  return points[points.length - 1].y;
}

export function biggestDrops(
  points: Point[],
  duration: number,
  count = 3,
  window = 1.5
): Drop[] {
  if (points.length < 2 || duration <= 0) {
    return [];
  }

  const candidates: Drop[] = [];

  if (duration <= window) {
    const yStart = interpolateY(points, 0);
    const yEnd = interpolateY(points, 1);
    const lost = (yStart - yEnd) * 100;
    if (lost >= 3) {
      candidates.push({
        from: 0,
        to: duration,
        lost: lost
      });
    }
  } else {
    const step = 0.25;
    for (let t = 0; t <= duration - window; t += step) {
      const xStart = t / duration;
      const xEnd = (t + window) / duration;
      const yStart = interpolateY(points, xStart);
      const yEnd = interpolateY(points, xEnd);
      const lost = (yStart - yEnd) * 100;
      if (lost >= 3) {
        candidates.push({
          from: t,
          to: t + window,
          lost: lost
        });
      }
    }
  }

  candidates.sort((a, b) => b.lost - a.lost);

  const selected: Drop[] = [];
  for (const cand of candidates) {
    if (selected.length >= count) {
      break;
    }
    let overlaps = false;
    for (const sel of selected) {
      if (cand.from < sel.to && cand.to > sel.from) {
        overlaps = true;
        break;
      }
    }
    if (!overlaps) {
      selected.push(cand);
    }
  }

  // Narrow each to where the fall really is, so "go there" lands on it and not a second early.
  const fall = (from: number, to: number) => (interpolateY(points, from / duration) - interpolateY(points, to / duration)) * 100;
  for (const d of selected) {
    const keep = d.lost * 0.9;
    while (d.to - d.from > 0.5 && fall(d.from + 0.25, d.to) >= keep) d.from += 0.25;
    while (d.to - d.from > 0.5 && fall(d.from, d.to - 0.25) >= keep) d.to -= 0.25;
    d.lost = fall(d.from, d.to);
  }

  selected.sort((a, b) => a.from - b.from);

  return selected.map((d) => ({
    from: Math.round(d.from * 100) / 100,
    to: Math.round(d.to * 100) / 100,
    lost: Math.round(d.lost * 10) / 10
  }));
}

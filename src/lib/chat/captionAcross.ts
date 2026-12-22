import { findWords } from "@/lib/chat/findWords";

export interface CueText {
  id: string;
  start: number;
  text: string;
}

export interface CaptionFix {
  cueId: string;
  from: string;
  to: string;
}

export function fixAcrossTwo(
  cues: CueText[],
  from: string,
  to: string,
  atSec: number
): CaptionFix[] | null {
  const fromTrimmed = from.trim();
  const toTrimmed = to.trim();
  const toWords = toTrimmed.split(/\s+/).filter((w) => w.length > 0);
  if (toWords.length < 2) {
    return null;
  }

  const sorted = [...cues].sort((a, b) => a.start - b.start);

  let best: {
    a: CueText;
    b: CueText;
    idx: number;
    aLen: number;
  } | null = null;
  let bestDist = Infinity;

  for (let i = 0; i < sorted.length - 1; i++) {
    const A = sorted[i];
    const B = sorted[i + 1];
    const a = A.text.trim();
    const b = B.text.trim();
    const joined = a + " " + b;
    const idx = findWords(joined, fromTrimmed);
    if (idx === -1) {
      continue;
    }
    const crossesJoin =
      idx < a.length && idx + fromTrimmed.length > a.length + 1;
    if (!crossesJoin) {
      continue;
    }
    const dist = Math.abs(A.start - atSec);
    if (dist < bestDist) {
      bestDist = dist;
      best = { a: A, b: B, idx, aLen: a.length };
    }
  }

  if (!best || bestDist > 15) {
    return null;
  }

  const A = best.a;
  const B = best.b;
  const a = A.text.trim();
  const b = B.text.trim();
  const joined = a + " " + b;
  const idx = best.idx;
  const aLen = best.aLen;

  const partA = joined.slice(idx, aLen);
  const partB = joined.slice(aLen + 1, idx + fromTrimmed.length);

  const safeA = findWords(a, partA) === a.length - partA.length;
  const safeB = findWords(b, partB) === 0;
  if (!safeA || !safeB) {
    return null;
  }

  const partAWords = partA.split(/\s+/).filter((w) => w.length > 0);
  const k = partAWords.length;
  const nA = Math.max(1, Math.min(k, toWords.length - 1));
  const toA = toWords.slice(0, nA).join(" ");
  const toB = toWords.slice(nA).join(" ");

  const fixes: CaptionFix[] = [];
  if (partA !== toA) {
    fixes.push({ cueId: A.id, from: partA, to: toA });
  }
  if (partB !== toB) {
    fixes.push({ cueId: B.id, from: partB, to: toB });
  }

  if (fixes.length === 0) {
    return null;
  }

  return fixes;
}

export function captionsNear(cues: CueText[], atSec: number): string {
  const sorted = [...cues].sort((a, b) => a.start - b.start);
  if (sorted.length === 0) {
    return "";
  }

  let pickedIndex = -1;
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].start <= atSec + 0.5) {
      pickedIndex = i;
    }
  }
  if (pickedIndex === -1) {
    pickedIndex = 0;
  }

  const picked = sorted[pickedIndex];
  const next = sorted[pickedIndex + 1];

  if (next && next.start - picked.start <= 6) {
    return `"${picked.text.trim()}" then "${next.text.trim()}"`;
  }

  return `"${picked.text.trim()}"`;
}

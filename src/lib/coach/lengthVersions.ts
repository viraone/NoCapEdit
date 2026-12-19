import type { CutPieceInfo } from "@/lib/chat/chatBridge";
import type { Choice } from "@/lib/coach/sectionChoices";
import { lengthOf } from "@/lib/coach/spanParts";

export type LengthVersion = {
  id: "short" | "tight" | "full";
  pieces: CutPieceInfo[];
  seconds: number;
};

function overlaps(a: { start: number; end: number }, b: { start: number; end: number }) {
  return a.start < b.end && b.start < a.end;
}

function sumSeconds(pieces: CutPieceInfo[]): number {
  return pieces.reduce((acc, p) => acc + lengthOf(p), 0);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function lengthVersions(
  pieces: CutPieceInfo[],
  extras: Choice[],
  range: { min: number; max: number },
  openingIndex = 0
): LengthVersion[] {
  const result: LengthVersion[] = [];

  // tight: the pieces as given
  const tightSeconds = sumSeconds(pieces);
  result.push({
    id: "tight",
    pieces: [...pieces],
    seconds: round1(tightSeconds),
  });

  // short: subsets containing pieces[openingIndex], smaller than whole,
  // seconds >= range.min and seconds <= tightSeconds - 2, fewest seconds
  if (pieces.length > 1 && openingIndex >= 0 && openingIndex < pieces.length) {
    let bestShort: CutPieceInfo[] | null = null;
    let bestShortSeconds = Infinity;
    let bestShortWithLast: CutPieceInfo[] | null = null;
    let bestShortWithLastSeconds = Infinity;

    const n = pieces.length;
    // Iterate over all subsets using bitmask
    // We need subsets that:
    // 1. Contain openingIndex
    // 2. Are smaller than the whole (not all bits set)
    // 3. Seconds >= range.min
    // 4. Seconds <= tightSeconds - 2
    // 5. Prefer those containing the last piece; among those take fewest seconds.
    //    If none contain the last piece, take fewest seconds of all qualifying subsets.

    const fullMask = (1 << n) - 1;
    const openingBit = 1 << openingIndex;
    const lastBit = 1 << (n - 1);

    for (let mask = 0; mask <= fullMask; mask++) {
      // Must contain opening piece
      if ((mask & openingBit) === 0) continue;
      // Must be smaller than whole
      if (mask === fullMask) continue;

      const subset: CutPieceInfo[] = [];
      for (let i = 0; i < n; i++) {
        if (mask & (1 << i)) {
          subset.push(pieces[i]);
        }
      }

      const s = sumSeconds(subset);
      if (s >= range.min && s <= tightSeconds - 2) {
        if (s < bestShortSeconds) {
          bestShortSeconds = s;
          bestShort = subset;
        }
        if ((mask & lastBit) !== 0) {
          if (s < bestShortWithLastSeconds) {
            bestShortWithLastSeconds = s;
            bestShortWithLast = subset;
          }
        }
      }
    }

    const chosenShort = bestShortWithLast ?? bestShort;
    const chosenShortSeconds = bestShortWithLast ? bestShortWithLastSeconds : bestShortSeconds;

    if (chosenShort) {
      result.unshift({
        id: "short",
        pieces: chosenShort,
        seconds: round1(chosenShortSeconds),
      });
    }
  }

  // full: start with all pieces, add extras that don't overlap, end before last piece start, and keep total <= range.max
  const fullPieces: CutPieceInfo[] = [...pieces];
  let fullSeconds = tightSeconds;
  const lastPieceStart = pieces.length > 0 ? pieces[pieces.length - 1].start : Infinity;
  const openingStart = pieces.length > 0 && openingIndex >= 0 && openingIndex < pieces.length
    ? pieces[openingIndex].start
    : Infinity;
  let addedExtraBeforeOpening = false;

  for (const extra of extras) {
    if (extra.end > lastPieceStart) {
      continue;
    }

    const extraPiece: CutPieceInfo = {
      start: extra.start,
      end: extra.end,
      words: extra.words,
      label: "Proof",
    };
    if (extra.cuts) {
      extraPiece.cuts = extra.cuts;
    }

    const extraLen = lengthOf(extraPiece);
    const newTotal = fullSeconds + extraLen;

    if (newTotal > range.max) continue;

    let overlapsAny = false;
    for (const p of fullPieces) {
      if (overlaps(p, extraPiece)) {
        overlapsAny = true;
        break;
      }
    }
    if (overlapsAny) continue;

    if (extra.start < openingStart) {
      addedExtraBeforeOpening = true;
    }

    fullPieces.push(extraPiece);
    fullSeconds = newTotal;
  }

  if (addedExtraBeforeOpening && pieces.length > 0 && openingIndex >= 0 && openingIndex < pieces.length) {
    const openingPiece = pieces[openingIndex];
    const hookCopy: CutPieceInfo = {
      ...openingPiece,
      label: "Hook",
    };
    // Replace the original opening piece with the hook copy
    const idx = fullPieces.findIndex((p) => p === openingPiece);
    if (idx !== -1) {
      fullPieces[idx] = hookCopy;
    }
  }

  fullPieces.sort((a, b) => a.start - b.start);
  const fullRounded = round1(fullSeconds);

  if (fullRounded >= round1(tightSeconds) + 2) {
    result.push({
      id: "full",
      pieces: fullPieces,
      seconds: fullRounded,
    });
  }

  return result;
}

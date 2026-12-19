import type { BestPart } from "@/lib/chat/chatBridge";
import { lengthOf } from "@/lib/coach/spanParts";

export type CleanResult = {
  pick: BestPart;
  startsMoved: number;
  endsMoved: number;
  secondsSaved: number;
  changed: boolean;
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

interface PieceInput {
  start: number;
  end: number;
  words: string;
  label?: string;
  cuts?: { start: number; end: number }[];
}

interface Gap {
  start: number;
  end: number;
}

function clipCuts(
  cuts: { start: number; end: number }[],
  newStart: number,
  newEnd: number
): { start: number; end: number }[] {
  const clipped: { start: number; end: number }[] = [];
  for (const c of cuts) {
    const s = Math.max(c.start, newStart);
    const e = Math.min(c.end, newEnd);
    if (e > s) {
      clipped.push({ start: s, end: e });
    }
  }
  return clipped;
}

function mergeCuts(cuts: { start: number; end: number }[]): { start: number; end: number }[] {
  if (cuts.length === 0) return [];
  const sorted = [...cuts].sort((a, b) => a.start - b.start);
  const merged: { start: number; end: number }[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const last = merged[merged.length - 1];
    const cur = sorted[i];
    if (cur.start <= last.end) {
      last.end = Math.max(last.end, cur.end);
    } else {
      merged.push(cur);
    }
  }
  return merged;
}

export function cleanPick(
  pick: BestPart,
  gaps: Gap[],
  videoSeconds: number,
  range: { min: number; max: number }
): CleanResult {
  const pieces = pick.pieces;
  let startsMoved = 0;
  let endsMoved = 0;
  let anyChanged = false;

  const newPieces: PieceInput[] = [];

  for (const piece of pieces) {
    const oldStart = piece.start;
    const oldEnd = piece.end;
    const oldCuts = piece.cuts ? [...piece.cuts] : [];

    // 1. New start
    let newStart = oldStart;
    let startChanged = false;

    // Check if a gap contains the start: gap.start <= start < gap.end
    for (const gap of gaps) {
      if (gap.start <= oldStart && oldStart < gap.end && gap.end < piece.end) {
        newStart = Math.max(oldStart, gap.end - 0.1);
        startChanged = true;
        break;
      }
    }

    if (!startChanged) {
      // (b) among gaps with gap.end <= start, start - gap.end <= 1.0 and gap length >= 0.4, take the LATEST one
      let bestGapEnd = -Infinity;
      for (const gap of gaps) {
        if (gap.end <= oldStart && oldStart - gap.end <= 1.0 && gap.end - gap.start >= 0.4) {
          if (gap.end > bestGapEnd) {
            bestGapEnd = gap.end;
          }
        }
      }
      if (bestGapEnd > -Infinity) {
        newStart = Math.max(0, bestGapEnd - 0.1);
        startChanged = true;
      }
    }

    if (!startChanged) {
      // (c) among gaps with gap.end <= start and start - gap.end <= 0.4, take the latest one
      let bestGapEnd = -Infinity;
      for (const gap of gaps) {
        if (gap.end <= oldStart && oldStart - gap.end <= 0.4) {
          if (gap.end > bestGapEnd) {
            bestGapEnd = gap.end;
          }
        }
      }
      if (bestGapEnd > -Infinity) {
        newStart = Math.max(0, bestGapEnd - 0.1);
        startChanged = true;
      }
    }

    newStart = round2(newStart);

    // 2. New end
    let newEnd = oldEnd;
    let endChanged = false;

    // Check if a gap contains the end: gap.start < end <= gap.end
    for (const gap of gaps) {
      if (gap.start < oldEnd && oldEnd <= gap.end && gap.start > newStart) {
        newEnd = Math.min(oldEnd, gap.start + 0.15);
        endChanged = true;
        break;
      }
    }

    if (!endChanged) {
      // Check if a gap starts at or after the end and no more than 0.4s after it
      for (const gap of gaps) {
        if (gap.start >= oldEnd && gap.start - oldEnd <= 0.4) {
          newEnd = Math.min(videoSeconds, gap.start + 0.15);
          endChanged = true;
          break;
        }
      }
    }

    newEnd = round2(newEnd);

    // 3. Silences: gaps strictly inside (newStart, newEnd) lasting at least 0.8s
    const silenceCuts: { start: number; end: number }[] = [];
    for (const gap of gaps) {
      if (gap.start > newStart && gap.end < newEnd) {
        const duration = gap.end - gap.start;
        if (duration >= 0.8) {
          silenceCuts.push({
            start: round2(gap.start + 0.2),
            end: round2(gap.end - 0.2),
          });
        }
      }
    }

    // Clip old cuts to new start/end
    const clippedOldCuts = clipCuts(oldCuts, newStart, newEnd);

    // Combine old cuts and silence cuts, sort and merge
    const allCuts = [...clippedOldCuts, ...silenceCuts];
    const mergedCuts = mergeCuts(allCuts);

    // Determine if this piece changed
    const startDiff = Math.abs(newStart - oldStart) > 0.005;
    const endDiff = Math.abs(newEnd - oldEnd) > 0.005;
    const cutsChanged = !cutsEqual(oldCuts, mergedCuts);

    if (startDiff) startsMoved++;
    if (endDiff) endsMoved++;
    if (startDiff || endDiff || cutsChanged) {
      anyChanged = true;
    }

    const newPiece: PieceInput = {
      start: newStart,
      end: newEnd,
      words: piece.words,
    };
    if (piece.label !== undefined) {
      newPiece.label = piece.label;
    }
    if (mergedCuts.length > 0) {
      newPiece.cuts = mergedCuts;
    }

    newPieces.push(newPiece);
  }

  // Compute total lengths before and after
  let totalBefore = 0;
  for (const piece of pieces) {
    totalBefore += lengthOf(piece);
  }

  let totalAfter = 0;
  for (const piece of newPieces) {
    totalAfter += lengthOf(piece);
  }

  const secondsSaved = round1(Math.max(0, totalBefore - totalAfter));

  if (!anyChanged) {
    return {
      pick,
      startsMoved: 0,
      endsMoved: 0,
      secondsSaved: 0,
      changed: false,
    };
  }

  // Build new pick
  const newPick: BestPart = {
    ...pick,
    start: newPieces[0].start,
    end: newPieces[newPieces.length - 1].end,
    pieces: newPieces as BestPart["pieces"],
  };

  // Rebuild the "length" check
  const total = totalAfter;
  const newChecks = pick.checks.map((check) => {
    if (check.id === "length") {
      return {
        id: "length",
        label: `${range.min} to ${range.max} seconds`,
        state: total >= range.min && total <= range.max ? "pass" : "fail",
        note: `${Math.round(total)} s`,
      };
    }
    return check;
  });

  newPick.checks = newChecks as BestPart["checks"];

  return {
    pick: newPick,
    startsMoved,
    endsMoved,
    secondsSaved,
    changed: true,
  };
}

function cutsEqual(
  a: { start: number; end: number }[] | undefined,
  b: { start: number; end: number }[]
): boolean {
  if (!a || a.length === 0) {
    return b.length === 0;
  }
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i].start - b[i].start) > 0.005 || Math.abs(a[i].end - b[i].end) > 0.005) {
      return false;
    }
  }
  return true;
}

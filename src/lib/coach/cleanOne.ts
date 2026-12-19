import type { BestPart } from "@/lib/chat/chatBridge";
import { cleanPick } from "@/lib/coach/cleanCuts";
import { lengthOf } from "@/lib/coach/spanParts";

interface Gap {
  start: number;
  end: number;
}

export function cleanOne(
  pick: BestPart,
  start: number,
  gaps: Gap[],
  videoSeconds: number,
  range: { min: number; max: number }
): {
  pick: BestPart;
  changed: boolean;
  startsMoved: number;
  endsMoved: number;
  secondsSaved: number;
} {
  const pieceIndex = pick.pieces.findIndex(
    (p) => Math.abs(p.start - start) <= 0.001
  );

  if (pieceIndex === -1) {
    return {
      pick,
      changed: false,
      startsMoved: 0,
      endsMoved: 0,
      secondsSaved: 0,
    };
  }

  const targetPiece = pick.pieces[pieceIndex];
  const singlePiecePick: BestPart = {
    ...pick,
    pieces: [targetPiece],
  };

  const result = cleanPick(singlePiecePick, gaps, videoSeconds, range);

  if (!result.changed) {
    return {
      pick,
      changed: false,
      startsMoved: 0,
      endsMoved: 0,
      secondsSaved: 0,
    };
  }

  const cleanedPiece = result.pick.pieces[0];
  const newPieces = pick.pieces.map((p, i) =>
    i === pieceIndex ? cleanedPiece : p
  );

  let minStart = Infinity;
  let maxEnd = -Infinity;
  for (const p of newPieces) {
    if (p.start < minStart) minStart = p.start;
    if (p.end > maxEnd) maxEnd = p.end;
  }

  const newPick: BestPart = {
    ...pick,
    start: minStart,
    end: maxEnd,
    pieces: newPieces as BestPart["pieces"],
  };

  let total = 0;
  for (const p of newPieces) {
    total += lengthOf(p);
  }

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
    changed: true,
    startsMoved: result.startsMoved,
    endsMoved: result.endsMoved,
    secondsSaved: result.secondsSaved,
  };
}

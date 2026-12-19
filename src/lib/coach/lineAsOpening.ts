
interface Piece {
  start: number;
  end: number;
  words: string;
  label?: string;
  cuts?: { start: number; end: number }[];
}

export function lineAsOpening<T extends Piece>(
  pieces: T[],
  openingIndex: number,
  line: { start: number; end: number; words: string }
): T[] {
  const hook: T = {
    ...pieces[openingIndex],
    start: line.start,
    end: line.end,
    words: line.words,
    label: "Hook",
    cuts: undefined,
  };

  const result: T[] = [hook];

  for (let i = 0; i < pieces.length; i++) {
    if (i === openingIndex) continue;
    const p = pieces[i];

    // Check for overlap
    const overlapStart = Math.max(p.start, line.start);
    const overlapEnd = Math.min(p.end, line.end);
    const overlap = overlapEnd - overlapStart;

    if (overlap <= 0) {
      result.push(p);
      continue;
    }

    const beforeLen = line.start - p.start;
    const afterLen = p.end - line.end;

    let newStart: number;
    let newEnd: number;

    if (beforeLen > afterLen) {
      newStart = p.start;
      newEnd = line.start;
    } else {
      newStart = line.end;
      newEnd = p.end;
    }

    const newDuration = newEnd - newStart;
    if (newDuration < 1) {
      continue;
    }

    const newCuts = p.cuts?.filter(c => c.start >= newStart && c.end <= newEnd);
    
    const newPiece: T = {
      ...p,
      start: newStart,
      end: newEnd,
    };

    if (newCuts && newCuts.length > 0) {
      newPiece.cuts = newCuts;
    } else {
      delete newPiece.cuts;
    }

    result.push(newPiece);
  }

  return result;
}

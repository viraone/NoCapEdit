import { partsOf } from "@/lib/coach/spanParts";
import type { Span } from "@/lib/coach/editPiece";

export function fitWords<T extends { start: number; end: number; text: string; words?: { start: number; end: number; text: string }[] }>(cues: T[], before: Span, after: Span, keepOut?: {start:number;end:number}[]): T[] {
  const beforeParts = partsOf(before);
  const afterParts = partsOf(after);

  const isKeptOut = (start: number, end: number) => {
    if (!keepOut || keepOut.length === 0) {
      return false;
    }
    const mid = (start + end) / 2;
    return keepOut.some(k => mid >= k.start && mid <= k.end);
  };

  const spansEqual = (a: Span, b: Span) => {
    if (a.start !== b.start || a.end !== b.end) {
      return false;
    }
    const aCuts = a.cuts || [];
    const bCuts = b.cuts || [];
    if (aCuts.length !== bCuts.length) {
      return false;
    }
    for (let i = 0; i < aCuts.length; i++) {
      if (aCuts[i].start !== bCuts[i].start || aCuts[i].end !== bCuts[i].end) {
        return false;
      }
    }
    return true;
  };

  const belongsToBefore = (start: number, end: number) => {
    const mid = (start + end) / 2;
    return beforeParts.some(p => mid >= p.start && mid <= p.end);
  };

  const belongsToAfter = (start: number, end: number) => {
    const mid = (start + end) / 2;
    return afterParts.some(p => mid >= p.start && mid <= p.end);
  };

  const adjustShortBelonging = (start: number, end: number) => {
    if (end - start >= 0.2) {
      return { start, end };
    }
    const mid = (start + end) / 2;
    const part = afterParts.find(p => mid >= p.start && mid <= p.end);
    if (!part) {
      return { start, end };
    }
    const newEnd = Math.min(part.end, start + 0.2);
    let newStart = start;
    if (newEnd - newStart < 0.2) {
      newStart = Math.max(part.start, newEnd - 0.2);
    }
    return { start: round2(newStart), end: round2(newEnd) };
  };

  const adjustNonBelonging = (start: number, end: number) => {
    const mid = (start + end) / 2;
    let newStart = start;
    let newEnd = end;

    if (Math.abs(after.start - before.start) > 0.005 && start < after.start && after.start < end && mid < after.start) {
      newEnd = after.start - 0.01;
      newStart = Math.min(start, newEnd - 0.2);
    }

    if (Math.abs(after.end - before.end) > 0.005 && start < after.end && after.end < end && mid > after.end) {
      newStart = after.end + 0.01;
      newEnd = Math.max(end, newStart + 0.2);
    }

    return { start: round2(newStart), end: round2(newEnd) };
  };

  const findNearestPart = (start: number) => {
    let nearest = afterParts[0];
    let minDist = Infinity;
    for (const p of afterParts) {
      const dist = Math.max(p.start - start, start - p.end, 0);
      if (dist < minDist) {
        minDist = dist;
        nearest = p;
      }
    }
    return nearest;
  };

  const round2 = (n: number) => Math.round(n * 100) / 100;

  const spansAreEqual = spansEqual(before, after);
  let changed = false;
  const result = cues.map(cue => {
    if (!cue.words || cue.words.length === 0) {
      // Unit is the cue itself
      if (isKeptOut(cue.start, cue.end)) {
        return cue;
      }
      if (!belongsToBefore(cue.start, cue.end)) {
        const adj = adjustNonBelonging(cue.start, cue.end);
        if (adj.start === cue.start && adj.end === cue.end) {
          return cue;
        }
        changed = true;
        return {
          ...cue,
          start: adj.start,
          end: adj.end
        };
      }
      if (belongsToAfter(cue.start, cue.end)) {
        if (!spansAreEqual) {
          const adj = adjustShortBelonging(cue.start, cue.end);
          if (adj.start === cue.start && adj.end === cue.end) {
            return cue;
          }
          changed = true;
          return {
            ...cue,
            start: adj.start,
            end: adj.end
          };
        }
        return cue;
      }
      
      const part = findNearestPart(cue.start);
      let newStart = Math.max(cue.start, part.start);
      let newEnd = Math.min(cue.end, part.end);

      if (newEnd - newStart < 0.2) {
        const partMid = (part.start + part.end) / 2;
        if (cue.start > partMid) {
          newEnd = part.end;
          newStart = Math.max(part.start, part.end - 0.2);
        } else {
          newStart = part.start;
          newEnd = Math.min(part.end, part.start + 0.2);
        }
      }

      newStart = round2(newStart);
      newEnd = round2(newEnd);

      if (newStart === cue.start && newEnd === cue.end) {
        return cue;
      }

      changed = true;
      return {
        ...cue,
        start: newStart,
        end: newEnd
      };
    } else {
      // Units are the words
      let cueChanged = false;
      const newWords = cue.words.map(word => {
        if (isKeptOut(word.start, word.end)) {
          return word;
        }
        if (!belongsToBefore(word.start, word.end)) {
          const adj = adjustNonBelonging(word.start, word.end);
          if (adj.start === word.start && adj.end === word.end) {
            return word;
          }
          cueChanged = true;
          return {
            ...word,
            start: adj.start,
            end: adj.end
          };
        }
        if (belongsToAfter(word.start, word.end)) {
          if (!spansAreEqual) {
            const adj = adjustShortBelonging(word.start, word.end);
            if (adj.start === word.start && adj.end === word.end) {
              return word;
            }
            cueChanged = true;
            return {
              ...word,
              start: adj.start,
              end: adj.end
            };
          }
          return word;
        }

        const part = findNearestPart(word.start);
        let newStart = Math.max(word.start, part.start);
        let newEnd = Math.min(word.end, part.end);

        if (newEnd - newStart < 0.2) {
          const partMid = (part.start + part.end) / 2;
          if (word.start > partMid) {
            newEnd = part.end;
            newStart = Math.max(part.start, part.end - 0.2);
          } else {
            newStart = part.start;
            newEnd = Math.min(part.end, part.start + 0.2);
          }
        }

        newStart = round2(newStart);
        newEnd = round2(newEnd);

        if (newStart === word.start && newEnd === word.end) {
          return word;
        }

        cueChanged = true;
        return {
          ...word,
          start: newStart,
          end: newEnd
        };
      });

      if (!cueChanged) {
        return cue;
      }

      changed = true;
      const firstWord = newWords[0];
      const lastWord = newWords[newWords.length - 1];
      
      return {
        ...cue,
        words: newWords,
        start: firstWord.start,
        end: lastWord.end
      };
    }
  });

  if (!changed) {
    return cues;
  }

  return result;
}

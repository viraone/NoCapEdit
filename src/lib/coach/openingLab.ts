import type { Span, Word } from "./editPiece";
import { partsOf } from "./spanParts";

export type Part = { start: number; end: number };

export function firstSeconds(parts: Part[], seconds: number): Part[] {
  const result: Part[] = [];
  let remaining = seconds;
  for (const part of parts) {
    if (remaining <= 0) break;
    const len = part.end - part.start;
    if (len <= remaining) {
      result.push({ start: part.start, end: part.end });
      remaining -= len;
    } else {
      result.push({ start: part.start, end: part.start + remaining });
      remaining = 0;
    }
  }
  return result;
}

const PROBLEM_WORDS = new Set([
  "odor",
  "odour",
  "odors",
  "smell",
  "smells",
  "smelly",
  "smelling",
  "stink",
  "stinks",
  "stinking",
  "stinky",
  "stench",
  "ammonia",
  "reek",
  "reeks",
  "problem",
]);

function stripWord(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z']/g, "");
}

export function problemWord(words: Word[], parts: Part[]): { word: string; at: number } | null {
  let playTime = 0;
  for (const part of parts) {
    for (const w of words) {
      const mid = (w.start + w.end) / 2;
      if (mid >= part.start && mid < part.end) {
        const stripped = stripWord(w.text);
        if (PROBLEM_WORDS.has(stripped)) {
          const offset = Math.max(0, w.start - part.start);
          const at = Math.round((playTime + offset) * 10) / 10;
          return { word: stripped, at };
        }
      }
    }
    playTime += part.end - part.start;
  }
  return null;
}

type Piece = { start: number; end: number; words: string; label?: string; cuts?: Part[] };

function wordsInSpan(words: Word[], span: Span): Word[] {
  const parts = partsOf(span);
  return words.filter((w) => {
    const mid = (w.start + w.end) / 2;
    return parts.some((p) => mid >= p.start && mid < p.end);
  });
}

function splitSentences(words: Word[]): Word[][] {
  const sentences: Word[][] = [];
  let current: Word[] = [];
  for (const w of words) {
    current.push(w);
    const text = w.text.trim();
    if (/[.?!]["']?$/.test(text)) {
      sentences.push(current);
      current = [];
    }
  }
  if (current.length > 0) {
    sentences.push(current);
  }
  return sentences;
}

function sentenceText(words: Word[]): string {
  return words.map((w) => w.text).join(" ").replace(/’/g, "'").toLowerCase();
}

const MATCH_RE = /\b(forget|forgets|forgot|forgetting)\b|\b(doesn't|don't|can't|couldn't|didn't|never|not|no longer) (even )?(smell|smells|stink|stinks)\b|\bno (more )?(smell|odor|odour|stink)\b/;

function findMatchStart(sentence: Word[]): number {
  const text = sentenceText(sentence);
  const match = MATCH_RE.exec(text);
  if (!match) return -1;
  const matchIndex = match.index;
  let charCount = 0;
  for (let i = 0; i < sentence.length; i++) {
    const w = sentence[i];
    const wText = w.text.replace(/’/g, "'");
    if (charCount <= matchIndex && matchIndex < charCount + wText.length) {
      return i;
    }
    charCount += wText.length + 1;
  }
  return -1;
}

function startBoundary(w: Word, piece: Piece, gaps: Part[]): number {
  const cuts = piece.cuts || [];
  let bestCut: number | null = null;
  for (const c of cuts) {
    if (c.end <= w.start + 0.1 && w.start - c.end <= 1.0) {
      if (bestCut === null || c.end > bestCut) {
        bestCut = c.end;
      }
    }
  }
  if (bestCut !== null) {
    return Math.max(piece.start, bestCut);
  }

  let bestGap: number | null = null;
  for (const g of gaps) {
    if (g.end - g.start >= 0.3) {
      if (g.end <= w.start + 0.1 && w.start - g.end <= 1.0) {
        if (bestGap === null || g.end > bestGap) {
          bestGap = g.end;
        }
      }
    }
  }
  if (bestGap !== null) {
    return Math.max(piece.start, bestGap - 0.1);
  }

  return Math.max(piece.start, w.start - 0.1);
}

function endBoundary(w: Word, piece: Piece, gaps: Part[]): number {
  const cuts = piece.cuts || [];
  for (const c of cuts) {
    if (c.start >= w.end - 0.5 && c.start <= w.end + 1.0) {
      return Math.min(piece.end, c.start);
    }
  }

  for (const g of gaps) {
    if (g.start >= w.end - 0.2 && g.start <= w.end + 0.5) {
      return Math.min(piece.end, g.start + 0.15);
    }
  }

  return Math.min(piece.end, w.end + 0.1);
}

export function payoffSplit<T extends Piece>(pieces: T[], words: Word[], gaps: Part[]): { pieces: T[]; hook: Part; dropped: string } | null {
  if (pieces.some((p) => p.label === "Hook")) {
    return null;
  }

  let targetPieceIdx = -1;
  let targetSentenceIdx = -1;
  let matchStartWordIdx = -1;

  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i];
    const pieceWords = wordsInSpan(words, piece);
    const sentences = splitSentences(pieceWords);
    for (let j = 0; j < sentences.length; j++) {
      const sent = sentences[j];
      const text = sentenceText(sent);
      if (MATCH_RE.test(text)) {
        targetPieceIdx = i;
        targetSentenceIdx = j;
        matchStartWordIdx = findMatchStart(sent);
        break;
      }
    }
    if (targetPieceIdx !== -1) break;
  }

  if (targetPieceIdx === -1) {
    return null;
  }

  const piece = pieces[targetPieceIdx];
  const pieceWords = wordsInSpan(words, piece);
  const sentences = splitSentences(pieceWords);
  const matchingSentence = sentences[targetSentenceIdx];

  // Find hook first word
  let hookFirstWordIdx = 0;
  for (let k = 0; k < matchStartWordIdx; k++) {
    const w = matchingSentence[k];
    const t = w.text.trim();
    if (t.endsWith(",") || t.endsWith(";") || t.endsWith(":")) {
      hookFirstWordIdx = k + 1;
    }
  }

  const firstWordText = matchingSentence[hookFirstWordIdx]?.text.trim().toLowerCase();
  if (firstWordText === "and" || firstWordText === "so" || firstWordText === "but" || firstWordText === "because") {
    hookFirstWordIdx++;
  }

  const hookFirstWord = matchingSentence[hookFirstWordIdx];
  if (!hookFirstWord) {
    return null;
  }

  // Check if hook's first word is the first word of the first piece
  const firstPiece = pieces[0];
  const firstPieceWords = wordsInSpan(words, firstPiece);
  if (firstPieceWords.length > 0 && firstPieceWords[0].start === hookFirstWord.start && firstPieceWords[0].end === hookFirstWord.end) {
    return null;
  }

  // Determine boundaries
  const hookStart = startBoundary(hookFirstWord, piece, gaps);
  
  const isLastSentence = targetSentenceIdx === sentences.length - 1;
  const lastWordOfMatching = matchingSentence[matchingSentence.length - 1];
  const hookEnd = isLastSentence ? piece.end : endBoundary(lastWordOfMatching, piece, gaps);

  // Dropped words: words in matching sentence before hookFirstWord
  const droppedWords = matchingSentence.slice(0, hookFirstWordIdx);
  const dropped = droppedWords.map((w) => w.text).join(" ");

  // Build new pieces
  const newPieces: T[] = [];
  for (let i = 0; i < pieces.length; i++) {
    if (i !== targetPieceIdx) {
      newPieces.push(pieces[i]);
      continue;
    }

    // Before piece
    if (targetSentenceIdx > 0) {
      const prevSentence = sentences[targetSentenceIdx - 1];
      const lastWordPrev = prevSentence[prevSentence.length - 1];
      const beforeEnd = endBoundary(lastWordPrev, piece, gaps);
      const beforeStart = piece.start;
      if (beforeEnd - beforeStart >= 1.0) {
        const beforeSpan: Span = { start: beforeStart, end: beforeEnd };
        const beforeWords = wordsInSpan(words, beforeSpan);
        const beforeCuts = (piece.cuts || []).filter((c) => c.start >= beforeStart && c.end <= beforeEnd);
        const beforePiece: T = {
          ...piece,
          start: beforeStart,
          end: beforeEnd,
          cuts: beforeCuts.length > 0 ? beforeCuts : undefined,
          words: beforeWords.map((w) => w.text).join(" "),
        };
        newPieces.push(beforePiece);
      }
    }

    // Hook piece
    const hookSpan: Span = { start: hookStart, end: hookEnd };
    const hookWords = wordsInSpan(words, hookSpan);
    const hookCuts = (piece.cuts || []).filter((c) => c.start >= hookStart && c.end <= hookEnd);
    const hookPiece: T = {
      ...piece,
      start: hookStart,
      end: hookEnd,
      cuts: hookCuts.length > 0 ? hookCuts : undefined,
      words: hookWords.map((w) => w.text).join(" "),
      label: "Hook",
    };
    newPieces.push(hookPiece);

    // After piece
    if (targetSentenceIdx < sentences.length - 1) {
      const nextSentence = sentences[targetSentenceIdx + 1];
      const firstWordNext = nextSentence[0];
      const afterStart = startBoundary(firstWordNext, piece, gaps);
      const afterEnd = piece.end;
      if (afterEnd - afterStart >= 1.0) {
        const afterSpan: Span = { start: afterStart, end: afterEnd };
        const afterWords = wordsInSpan(words, afterSpan);
        const afterCuts = (piece.cuts || []).filter((c) => c.start >= afterStart && c.end <= afterEnd);
        const afterPiece: T = {
          ...piece,
          start: afterStart,
          end: afterEnd,
          cuts: afterCuts.length > 0 ? afterCuts : undefined,
          words: afterWords.map((w) => w.text).join(" "),
          label: "Proof",
        };
        newPieces.push(afterPiece);
      }
    }
  }

  newPieces.sort((a, b) => a.start - b.start);

  return {
    pieces: newPieces,
    hook: { start: hookStart, end: hookEnd },
    dropped,
  };
}

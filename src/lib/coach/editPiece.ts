export type Word = { start: number; end: number; text: string };
export type Span = { start: number; end: number; cuts?: { start: number; end: number }[] };

export function allWords(lines: { start: number; end: number; text: string; words?: Word[] }[]): Word[] {
  const result: Word[] = [];
  for (const line of lines) {
    if (line.words && line.words.length > 0) {
      for (const w of line.words) {
        if (w.text.trim() !== "") {
          result.push(w);
        }
      }
    } else {
      const text = line.text.trim();
      if (text !== "") {
        result.push({ start: line.start, end: line.end, text });
      }
    }
  }
  result.sort((a, b) => a.start - b.start);
  return result;
}

export function limits(pieces: Span[], i: number, duration: number): { lo: number; hi: number } {
  const mid = (p: Span) => (p.start + p.end) / 2;
  const currentMid = mid(pieces[i]);

  let lo = 0;
  for (let j = 0; j < pieces.length; j++) {
    if (j === i) continue;
    if (mid(pieces[j]) < currentMid) {
      lo = Math.max(lo, pieces[j].end);
    }
  }
  lo = Math.min(lo, pieces[i].start);

  let hi = duration;
  for (let j = 0; j < pieces.length; j++) {
    if (j === i) continue;
    if (mid(pieces[j]) >= currentMid) {
      hi = Math.min(hi, pieces[j].start);
    }
  }
  hi = Math.max(hi, pieces[i].end);

  return { lo, hi };
}

export function wordsIn(words: Word[], span: Span): Word[] {
  return words.filter(w => {
    const mid = (w.start + w.end) / 2;
    if (mid < span.start || mid > span.end) return false;
    if (span.cuts) {
      for (const cut of span.cuts) {
        if (mid > cut.start && mid < cut.end) return false;
      }
    }
    return true;
  });
}

export function textOf(words: Word[], span: Span): string {
  return wordsIn(words, span).map(w => w.text).join(" ");
}

export function moveStart(words: Word[], span: Span, t: number, lo: number): Span {
  const currentWords = wordsIn(words, span);
  if (currentWords.length === 0) return span;
  const lastWord = currentWords[currentWords.length - 1];

  const candidates = words.filter(w => {
    const mid = (w.start + w.end) / 2;
    return mid >= lo && w.start <= lastWord.start;
  });

  if (candidates.length === 0) return span;

  let nearest = candidates[0];
  let minDist = Math.abs(nearest.start - t);
  for (let i = 1; i < candidates.length; i++) {
    const dist = Math.abs(candidates[i].start - t);
    if (dist < minDist) {
      minDist = dist;
      nearest = candidates[i];
    }
  }

  const prevWord = [...words].reverse().find(w => w.end <= nearest.start);
  const prevEnd = prevWord ? prevWord.end : 0;
  
  let newStart = Math.max(lo, prevEnd, nearest.start - 0.15);
  if (newStart > nearest.start && lo <= nearest.start) {
    newStart = nearest.start;
  }
  
  return { start: newStart, end: span.end };
}

export function moveEnd(words: Word[], span: Span, t: number, hi: number): Span {
  const currentWords = wordsIn(words, span);
  if (currentWords.length === 0) return span;
  const firstWord = currentWords[0];

  const candidates = words.filter(w => {
    const mid = (w.start + w.end) / 2;
    return mid <= hi && w.end >= firstWord.end;
  });

  if (candidates.length === 0) return span;

  let nearest = candidates[0];
  let minDist = Math.abs(nearest.end - t);
  for (let i = 1; i < candidates.length; i++) {
    const dist = Math.abs(candidates[i].end - t);
    if (dist < minDist) {
      minDist = dist;
      nearest = candidates[i];
    }
  }

  const nextWord = words.find(w => w.start >= nearest.end);
  const nextStart = nextWord ? nextWord.start : hi;

  let newEnd = Math.min(hi, nextStart, nearest.end + 0.15);
  if (newEnd < nearest.end && hi >= nearest.end) {
    newEnd = nearest.end;
  }

  return { start: span.start, end: newEnd };
}

export function stepStart(words: Word[], span: Span, step: -1 | 1, lo: number): Span {
  const currentWords = wordsIn(words, span);
  if (currentWords.length === 0) return span;
  const firstWord = currentWords[0];
  
  let targetWord: Word | undefined;
  if (step === -1) {
    const prevWords = words.filter(w => w.end <= firstWord.start);
    if (prevWords.length > 0) {
      targetWord = prevWords[prevWords.length - 1];
    }
  } else {
    const nextWords = words.filter(w => w.start >= firstWord.end);
    if (nextWords.length > 0) {
      targetWord = nextWords[0];
    }
  }

  if (!targetWord) return span;
  
  return moveStart(words, span, targetWord.start, lo);
}

export function stepEnd(words: Word[], span: Span, step: -1 | 1, hi: number): Span {
  const currentWords = wordsIn(words, span);
  if (currentWords.length === 0) return span;
  const lastWord = currentWords[currentWords.length - 1];

  let targetWord: Word | undefined;
  if (step === -1) {
    const prevWords = words.filter(w => w.end <= lastWord.start);
    if (prevWords.length > 0) {
      targetWord = prevWords[prevWords.length - 1];
    }
  } else {
    const nextWords = words.filter(w => w.start >= lastWord.end);
    if (nextWords.length > 0) {
      targetWord = nextWords[0];
    }
  }

  if (!targetWord) return span;

  return moveEnd(words, span, targetWord.end, hi);
}

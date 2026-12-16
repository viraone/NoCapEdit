import { describe, test, expect } from 'vitest';
import { allWords, limits, wordsIn, textOf, moveStart, stepStart, stepEnd, Word, Span } from '../lib/coach/editPiece';

const words: Word[] = [
  { start: 5.0, end: 5.2, text: "So" },
  { start: 5.3, end: 5.5, text: "the" },
  { start: 5.6, end: 6.0, text: "air" }
];

describe('editPiece', () => {
  test('allWords with words', () => {
    const lines = [{ start: 5.0, end: 6.0, text: "So the air", words }];
    expect(allWords(lines)).toEqual(words);
  });

  test('allWords without words', () => {
    const lines = [{ start: 5.0, end: 6.0, text: "So the air" }];
    expect(allWords(lines)).toEqual([{ start: 5.0, end: 6.0, text: "So the air" }]);
  });

  test('allWords drops empty', () => {
    const lines = [{ start: 5.0, end: 6.0, text: "" }];
    expect(allWords(lines)).toEqual([]);
  });

  test('limits', () => {
    const pieces: Span[] = [{ start: 0, end: 5 }, { start: 5, end: 10 }, { start: 10, end: 15 }];
    expect(limits(pieces, 1, 20)).toEqual({ lo: 5, hi: 10 });
    expect(limits(pieces, 0, 20)).toEqual({ lo: 0, hi: 5 });
    expect(limits(pieces, 2, 20)).toEqual({ lo: 10, hi: 20 });
  });

  test('wordsIn', () => {
    const span: Span = { start: 5.25, end: 6.1 };
    expect(wordsIn(words, span)).toEqual([words[1], words[2]]);
  });

  test('textOf', () => {
    const span: Span = { start: 5.25, end: 6.1 };
    expect(textOf(words, span)).toBe("the air");
  });

  test('stepStart -1', () => {
    const span: Span = { start: 5.25, end: 6.1 };
    const res = stepStart(words, span, -1, 0);
    expect(res.start).toBeCloseTo(4.85, 2);
    expect(textOf(words, res)).toBe("So the air");
  });

  test('stepStart +1', () => {
    const span: Span = { start: 4.85, end: 6.1 };
    const res = stepStart(words, span, 1, 0);
    expect(res.start).toBeCloseTo(5.2, 2);
    expect(textOf(words, res)).toBe("the air");
  });

  test('moveStart never cuts into the word just before', () => {
    const res = moveStart(words, { start: 4.85, end: 6.1 }, 5.6, 0);
    expect(res.start).toBeCloseTo(5.5, 2);
    expect(textOf(words, res)).toBe("air");
  });

  test('stepEnd -1', () => {
    const span: Span = { start: 4.85, end: 6.15 };
    const res = stepEnd(words, span, -1, 10);
    expect(res.end).toBeCloseTo(5.6, 2);
    expect(textOf(words, res)).toBe("So the");
  });

  test('stepStart unchanged if lo blocks', () => {
    const span: Span = { start: 5.25, end: 6.1 };
    const res = stepStart(words, span, -1, 5.25);
    expect(res).toEqual(span);
  });

  test('limits unchanged for time-ordered list', () => {
    const pieces: Span[] = [
      { start: 25, end: 33 },
      { start: 34, end: 43 },
      { start: 71, end: 77 }
    ];
    expect(limits(pieces, 1, 100)).toEqual({ lo: 33, hi: 71 });
  });

  test('limits for out-of-order pieces', () => {
    const pieces: Span[] = [
      { start: 106.98, end: 115.24 },
      { start: 34.22, end: 43 },
      { start: 71, end: 77 }
    ];
    expect(limits(pieces, 0, 175)).toEqual({ lo: 77, hi: 175 });
    expect(limits(pieces, 1, 175)).toEqual({ lo: 0, hi: 71 });
    expect(limits(pieces, 2, 175)).toEqual({ lo: 43, hi: 106.98 });
  });

  test('stepStart and stepEnd work with out-of-order limits', () => {
    const oowWords: Word[] = [
      { start: 34.22, end: 35, text: "a" },
      { start: 35, end: 36, text: "b" },
      { start: 36, end: 37, text: "c" },
      { start: 37, end: 38, text: "d" },
      { start: 38, end: 39, text: "e" },
      { start: 39, end: 40, text: "f" },
      { start: 40, end: 41, text: "g" },
      { start: 41, end: 42, text: "h" },
      { start: 42, end: 43, text: "i" },
      { start: 71, end: 72, text: "j" },
      { start: 72, end: 73, text: "k" },
      { start: 73, end: 74, text: "l" },
      { start: 74, end: 75, text: "m" },
      { start: 75, end: 76, text: "n" },
      { start: 76, end: 77, text: "o" },
      { start: 105, end: 106, text: "p" },
      { start: 106, end: 106.98, text: "q" },
      { start: 106.98, end: 108, text: "r" },
      { start: 108, end: 109, text: "s" },
      { start: 109, end: 110, text: "t" },
      { start: 110, end: 111, text: "u" },
      { start: 111, end: 112, text: "v" },
      { start: 112, end: 113, text: "w" },
      { start: 113, end: 114, text: "x" },
      { start: 114, end: 115.24, text: "y" },
      { start: 115.24, end: 116, text: "z" },
      { start: 116, end: 117, text: "aa" },
      { start: 117, end: 118, text: "bb" }
    ];
    const span: Span = { start: 106.98, end: 115.24 };
    const lo = 77;
    const hi = 175;

    const resStart = stepStart(oowWords, span, -1, lo);
    expect(resStart.start).not.toBe(span.start);
    expect(resStart.start).toBeCloseTo(106, 2);

    const resEnd = stepEnd(oowWords, span, 1, hi);
    expect(resEnd.end).not.toBe(span.end);
    expect(resEnd.end).toBeCloseTo(116, 2);
  });
});

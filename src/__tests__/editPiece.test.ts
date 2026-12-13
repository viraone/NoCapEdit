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
});

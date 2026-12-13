import { describe, expect, it } from 'vitest';
import { pieceSeconds, fitChosen } from '../../desktop/lib/fitPieces.mjs';

describe('pieceSeconds', () => {
  it('counts the gap inside a run', () => {
    const clauses = [
      { start: 0, end: 2, wholeStart: true, wholeEnd: true },
      { start: 3, end: 5, wholeStart: true, wholeEnd: true },
    ];
    const chosen = [0, 1];
    // Run: 0-1. Duration: clauses[1].end - clauses[0].start + 0.3 = 5 - 0 + 0.3 = 5.3
    expect(pieceSeconds(chosen, clauses)).toBeCloseTo(5.3);
  });
});

describe('fitChosen', () => {
  const defaultOpts = {
    min: 0,
    max: 100,
    allowed: () => true,
    canOpen: () => true,
  };

  it('completes a half sentence', () => {
    const clauses = [
      { start: 0, end: 1, wholeStart: true, wholeEnd: false },
      { start: 1, end: 2, wholeStart: false, wholeEnd: true },
    ];
    const chosen = [0];
    const result = fitChosen(chosen, clauses, defaultOpts);
    expect(result).toEqual([0, 1]);
  });

  it('removes a half sentence that cannot be completed', () => {
    const clauses = [
      { start: 0, end: 1, wholeStart: true, wholeEnd: false },
      { start: 1, end: 2, wholeStart: false, wholeEnd: true },
    ];
    const chosen = [0];
    const opts = { ...defaultOpts, allowed: (i: number) => i !== 1 };
    const result = fitChosen(chosen, clauses, opts);
    expect(result).toEqual([]);
  });

  it('handles four pieces with max constraint', () => {
    // Four pieces of 3, 6, 5 and a last run of three sentences totalling 17 s with max 30
    // Let's construct clauses to match this.
    // Piece 1: 3s. Run 0-0. clauses[0].end - clauses[0].start + 0.3 = 3 => end-start = 2.7. Let's say 0 to 2.7.
    // Piece 2: 6s. Run 1-1. clauses[1].end - clauses[1].start + 0.3 = 6 => end-start = 5.7. Let's say 3 to 8.7.
    // Piece 3: 5s. Run 2-2. clauses[2].end - clauses[2].start + 0.3 = 5 => end-start = 4.7. Let's say 9 to 13.7.
    // Piece 4: 17s total for three sentences.
    // Let's make three sentences in one run.
    // Sentence 1: 5s. clauses[3].end - clauses[3].start + 0.3 = 5 => end-start = 4.7. 14 to 18.7.
    // Sentence 2: 6s. clauses[4].end - clauses[4].start + 0.3 = 6 => end-start = 5.7. 19 to 24.7.
    // Sentence 3: 6s. clauses[5].end - clauses[5].start + 0.3 = 6 => end-start = 5.7. 25 to 30.7.
    // Total for run 3-5: clauses[5].end - clauses[3].start + 0.3 = 30.7 - 14 + 0.3 = 17.0. Correct.
    // Total all: 3 + 6 + 5 + 17 = 31. Max 30.
    // Result should be <= 30, first piece unchanged, ending on wholeEnd.

    const clauses = [
      { start: 0, end: 2.7, wholeStart: true, wholeEnd: true },
      { start: 3, end: 8.7, wholeStart: true, wholeEnd: true },
      { start: 9, end: 13.7, wholeStart: true, wholeEnd: true },
      { start: 14, end: 18.7, wholeStart: true, wholeEnd: true },
      { start: 19, end: 24.7, wholeStart: true, wholeEnd: true },
      { start: 25, end: 30.7, wholeStart: true, wholeEnd: true },
    ];
    const chosen = [0, 1, 2, 3, 4, 5];
    const opts = { ...defaultOpts, max: 30 };
    const result = fitChosen(chosen, clauses, opts);

    expect(pieceSeconds(result, clauses)).toBeLessThanOrEqual(30);
    expect(result[0]).toBe(0);
    const lastIdx = result[result.length - 1];
    expect(clauses[lastIdx].wholeEnd).toBe(true);
  });

  it('tops up to min only when it fits', () => {
    const clauses = [
      { start: 0, end: 1, wholeStart: true, wholeEnd: true },
      { start: 2, end: 3, wholeStart: true, wholeEnd: true },
    ];
    const chosen = [0];
    // pieceSeconds([0]) = 1 - 0 + 0.3 = 1.3
    // pieceSeconds([0, 1]) = 3 - 0 + 0.3 = 3.3
    const opts = { ...defaultOpts, min: 2, max: 2.5 };
    const result = fitChosen(chosen, clauses, opts);
    expect(result).toEqual([0]);

    const opts2 = { ...defaultOpts, min: 2, max: 4 };
    const result2 = fitChosen(chosen, clauses, opts2);
    expect(result2).toEqual([0, 1]);
  });
});

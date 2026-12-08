import { describe, it, expect } from 'vitest';
import { isStartTrimFix, promiseLine } from '@/lib/coach/promiseMatch';

describe('isStartTrimFix', () => {
  const TRUE_CASES = [
    "Trim the start to 0:05.5 so the video opens directly on the punchline setup 'I get away with now?'",
    'Cut the start so the video begins at 0:29.9',
    'Start the video at 0:29.4 so it opens directly on the punchline',
    "Trim the start of the video to remove the initial 'Congratulations' banter.",
    'Cut the start so the video opens at 0:00.5 to skip the silence.',
    'Cut the first 3 seconds',
    "Open the video on the line 'x' by removing everything before it",
  ];
  const FALSE_CASES = [
    "Change the on-screen text from 'A' to 'What can I get away with now?'",
    'Add captions.',
    'Move the title so it does not cover the face',
    'Cut the end at 1:20',
    'Add a title in the first 3 seconds',
    'Make the opening line louder',
  ];

  it.each(TRUE_CASES)('true: %s', (s) => {
    expect(isStartTrimFix(s)).toBe(true);
  });

  it.each(FALSE_CASES)('false: %s', (s) => {
    expect(isStartTrimFix(s)).toBe(false);
  });
});

describe('promiseLine', () => {
  it('A) matches citizenship cue', () => {
    const cues = [
      { start: 0, end: 2, text: 'Congratulations, Shoei' },
      { start: 29.4, end: 31, text: 'After 25 long years,' },
      { start: 31, end: 33, text: 'I just got my US citizenship.' },
    ];
    const result = promiseLine(cues, 'Just got my US citizenship');
    expect(result).not.toBeNull();
    expect(result!.start).toBe(31);
    expect(result!.end).toBe(33);
  });

  it('B) returns null for unrelated promise', () => {
    const cues = [
      { start: 0, end: 2, text: 'Congratulations, Shoei' },
      { start: 29.4, end: 31, text: 'After 25 long years,' },
      { start: 31, end: 33, text: 'I just got my US citizenship.' },
    ];
    expect(promiseLine(cues, 'dating apps')).toBeNull();
  });

  it('C) spans two cues', () => {
    const cues = [
      { start: 0, end: 2, text: 'at my citizenship' },
      { start: 2, end: 4, text: 'ceremony it rained' },
    ];
    const result = promiseLine(cues, 'citizenship ceremony');
    expect(result).not.toBeNull();
    expect(result!.start).toBe(0);
    expect(result!.end).toBe(4);
  });

  it('D) widens line to include full promise words', () => {
    const cues = [
      { start: 10, end: 11, text: 'but I am a' },
      { start: 11, end: 12.25, text: 'mom to a 14 year' },
      { start: 12.25, end: 13, text: 'old Asian boy' },
    ];
    const result = promiseLine(cues, 'I am a mom to a 14 year old Asian boy');
    expect(result).not.toBeNull();
    expect(result!.start).toBe(10.25);
    expect(result!.end).toBe(13);
  });
});

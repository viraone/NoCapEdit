export type Swap = { from: string; to: string };

function normalize(word: string): string {
  return word.toLowerCase().replace(/[^a-z0-9']/g, "");
}

function stripPunctuation(word: string): string {
  return word.replace(/^[^\w']+/, "").replace(/[^\w']+$/, "");
}

function hasCapitalFirst(word: string): boolean {
  const stripped = stripPunctuation(word);
  if (stripped.length === 0) return false;
  return stripped[0] === stripped[0].toUpperCase() && stripped[0] !== stripped[0].toLowerCase();
}

function applyCapitalization(original: string, replacement: string): string {
  if (hasCapitalFirst(original)) {
    if (replacement.length > 0) {
      return replacement[0].toUpperCase() + replacement.slice(1);
    }
  }
  return replacement;
}

export function wordSwaps(caption: string, heard: string | null | undefined): Swap[] {
  if (!heard || heard.trim() === "") {
    return [];
  }

  const captionWords = caption.split(/\s+/).filter(w => w.length > 0);
  const heardWords = heard.split(/\s+/).filter(w => w.length > 0);

  if (captionWords.length === 0 || heardWords.length === 0) {
    return [];
  }

  const normCaption = captionWords.map(normalize);
  const normHeard = heardWords.map(normalize);

  const m = normCaption.length;
  const n = normHeard.length;

  // LCS DP table
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (normCaption[i - 1] === normHeard[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  // Backtrack to find matches
  const matches: { cIdx: number; hIdx: number }[] = [];
  let i = m;
  let j = n;
  while (i > 0 && j > 0) {
    if (normCaption[i - 1] === normHeard[j - 1]) {
      matches.push({ cIdx: i - 1, hIdx: j - 1 });
      i--;
      j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }
  matches.reverse();

  if (matches.length === 0) {
    return [];
  }

  const swaps: Swap[] = [];

  // Check gaps between matches
  let prevC = -1;
  let prevH = -1;

  for (const match of matches) {
    const cGapStart = prevC + 1;
    const cGapEnd = match.cIdx - 1;
    const hGapStart = prevH + 1;
    const hGapEnd = match.hIdx - 1;

    const cGapLen = cGapEnd - cGapStart + 1;
    const hGapLen = hGapEnd - hGapStart + 1;

    if (cGapLen === 1 && hGapLen === 1) {
      const fromWord = stripPunctuation(captionWords[cGapStart]);
      const toWord = stripPunctuation(heardWords[hGapStart]);
      if (fromWord && toWord) {
        swaps.push({ from: fromWord, to: toWord });
      }
    }

    prevC = match.cIdx;
    prevH = match.hIdx;
  }

  // Check trailing gap
  const cGapStart = prevC + 1;
  const hGapStart = prevH + 1;
  const cGapLen = captionWords.length - cGapStart;
  const hGapLen = heardWords.length - hGapStart;

  if (cGapLen === 1 && hGapLen === 1) {
    const fromWord = stripPunctuation(captionWords[cGapStart]);
    const toWord = stripPunctuation(heardWords[hGapStart]);
    if (fromWord && toWord) {
      swaps.push({ from: fromWord, to: toWord });
    }
  }

  if (swaps.length > 3) {
    return [];
  }

  return swaps;
}

export function swapWords<T extends { start: number; end: number; text: string; words?: { start: number; end: number; text: string }[] }>(
  cues: T[],
  span: { start: number; end: number },
  swaps: Swap[]
): T[] {
  if (swaps.length === 0) {
    return cues;
  }

  let changed = false;
  const newCues: T[] = [];

  for (const cue of cues) {
    const overlapsSpan = cue.start < span.end && cue.end > span.start;
    
    let cueChanged = false;
    let newText = cue.text;
    let newWords = cue.words;

    if (cue.words && cue.words.length > 0) {
      const updatedWords = [...cue.words];
      let wordsChanged = false;
      let textToReplace = cue.text;

      for (const swap of swaps) {
        const targetNorm = normalize(swap.from);
        for (let k = 0; k < updatedWords.length; k++) {
          const w = updatedWords[k];
          const wMid = (w.start + w.end) / 2;
          if (wMid >= span.start && wMid <= span.end) {
            if (normalize(w.text) === targetNorm) {
              const oldText = w.text;
              const strippedOld = stripPunctuation(oldText);
              const prefix = oldText.slice(0, oldText.indexOf(strippedOld));
              const suffix = oldText.slice(oldText.indexOf(strippedOld) + strippedOld.length);
              
              let replacement = swap.to;
              replacement = applyCapitalization(oldText, replacement);
              
              const newTextWord = prefix + replacement + suffix;
              
              if (newTextWord !== oldText) {
                updatedWords[k] = { ...w, text: newTextWord };
                wordsChanged = true;
                cueChanged = true;
                
                const idx = textToReplace.indexOf(oldText);
                if (idx !== -1) {
                  textToReplace = textToReplace.slice(0, idx) + newTextWord + textToReplace.slice(idx + oldText.length);
                }
              }
              break;
            }
          }
        }
      }

      if (wordsChanged) {
        newWords = updatedWords;
        newText = textToReplace;
      }
    } else {
      if (overlapsSpan) {
        for (const swap of swaps) {
          const targetNorm = normalize(swap.from);
          const textWords = cue.text.split(/\s+/);
          let found = false;
          for (let k = 0; k < textWords.length; k++) {
            const w = textWords[k];
            if (normalize(w) === targetNorm) {
              const strippedOld = stripPunctuation(w);
              const prefix = w.slice(0, w.indexOf(strippedOld));
              const suffix = w.slice(w.indexOf(strippedOld) + strippedOld.length);
              let replacement = swap.to;
              replacement = applyCapitalization(w, replacement);
              const newTextWord = prefix + replacement + suffix;
              
              if (newTextWord !== w) {
                textWords[k] = newTextWord;
                newText = textWords.join(" ");
                cueChanged = true;
                found = true;
                break;
              }
            }
          }
          if (found) break;
        }
      }
    }

    if (cueChanged) {
      changed = true;
      newCues.push({ ...cue, text: newText, words: newWords });
    } else {
      newCues.push(cue);
    }
  }

  if (!changed) {
    return cues;
  }

  return newCues;
}

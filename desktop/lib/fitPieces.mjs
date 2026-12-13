/**
 * @typedef {Object} Clause
 * @property {number} start
 * @property {number} end
 * @property {boolean} wholeStart
 * @property {boolean} wholeEnd
 */

/**
 * @typedef {Object} FitOpts
 * @property {number} min
 * @property {number} max
 * @property {(i:number)=>boolean} allowed
 * @property {(i:number)=>boolean} canOpen
 */

/**
 * Sum over runs of (clauses[last].end - clauses[first].start + 0.3).
 * @param {number[]} chosen
 * @param {Clause[]} clauses
 * @returns {number}
 */
export function pieceSeconds(chosen, clauses) {
  if (chosen.length === 0) return 0;
  let total = 0;
  let runStart = chosen[0];
  let runEnd = chosen[0];
  for (let k = 1; k < chosen.length; k++) {
    if (chosen[k] === runEnd + 1) {
      runEnd = chosen[k];
    } else {
      total += clauses[runEnd].end - clauses[runStart].start + 0.3;
      runStart = chosen[k];
      runEnd = chosen[k];
    }
  }
  total += clauses[runEnd].end - clauses[runStart].start + 0.3;
  return total;
}

/**
 * @param {number[]} chosen
 * @param {Clause[]} clauses
 * @param {FitOpts} opts
 * @returns {number[]}
 */
export function fitChosen(chosen, clauses, opts) {
  let result = [...chosen];

  // Helper to get runs as [startIdx, endIdx] pairs
  /**
   * @param {number[]} arr
   * @returns {[number, number][]}
   */
  function getRuns(arr) {
    if (arr.length === 0) return [];
    const runs = [];
    let s = arr[0];
    let e = arr[0];
    for (let k = 1; k < arr.length; k++) {
      if (arr[k] === e + 1) {
        e = arr[k];
      } else {
        runs.push([s, e]);
        s = arr[k];
        e = arr[k];
      }
    }
    runs.push([s, e]);
    return runs;
  }

  // 1. Make every run whole
  let changed = true;
  while (changed) {
    changed = false;
    const runs = getRuns(result);
    const newResult = [];
    for (let r = 0; r < runs.length; r++) {
      let [s, e] = runs[r];

      // Fix end: if clauses[e].wholeEnd is false
      if (!clauses[e].wholeEnd) {
        let newE = e;
        let canExtend = true;
        while (newE + 1 < clauses.length && !clauses[newE].wholeEnd) {
          newE++;
          if (!opts.allowed(newE)) {
            canExtend = false;
            break;
          }
        }
        if (canExtend && clauses[newE].wholeEnd) {
          e = newE;
          changed = true;
        } else {
          // Remove clauses from run's end back to last wholeEnd clause
          let newE2 = e;
          while (newE2 >= s && !clauses[newE2].wholeEnd) {
            newE2--;
          }
          if (newE2 >= s) {
            e = newE2;
            changed = true;
          } else {
            // No wholeEnd in this run, remove entire run
            // We'll handle this by not adding anything for this run
            // But we need to be careful with the loop structure
            // Let's mark this run as empty
            e = s - 1; // invalid range
            changed = true;
          }
        }
      }

      // Fix start: if clauses[s].wholeStart is false
      if (e >= s && !clauses[s].wholeStart) {
        let newS = s;
        let canExtend = true;
        while (newS - 1 >= 0 && !clauses[newS].wholeStart) {
          newS--;
          if (!opts.allowed(newS)) {
            canExtend = false;
            break;
          }
        }
        if (canExtend && clauses[newS].wholeStart) {
          s = newS;
          changed = true;
        } else {
          // Remove clauses from run's start up to next wholeStart clause
          let newS2 = s;
          while (newS2 <= e && !clauses[newS2].wholeStart) {
            newS2++;
          }
          if (newS2 <= e) {
            s = newS2;
            changed = true;
          } else {
            // No wholeStart in this run, remove entire run
            s = e + 1; // invalid range
            changed = true;
          }
        }
      }

      // Add valid clauses to newResult
      if (e >= s) {
        for (let i = s; i <= e; i++) {
          newResult.push(i);
        }
      }
    }
    result = newResult;
  }

  // 2. While pieceSeconds > max
  while (pieceSeconds(result, clauses) > opts.max) {
    const runs = getRuns(result);
    if (runs.length === 0) break;

    // (a) take the longest run that is not the first run and holds more than one sentence, and remove its last sentence
    let bestRunIdx = -1;
    let bestLen = -1;
    for (let r = 1; r < runs.length; r++) {
      const [s, e] = runs[r];
      // Count sentences in this run
      let sentenceCount = 0;
      let inSentence = false;
      for (let i = s; i <= e; i++) {
        if (clauses[i].wholeStart) {
          if (inSentence) sentenceCount++;
          inSentence = true;
        }
        if (clauses[i].wholeEnd) {
          if (inSentence) sentenceCount++;
          inSentence = false;
        }
      }
      if (inSentence) sentenceCount++; // incomplete sentence at end?
      // Actually, let's count sentences properly. A sentence is from wholeStart to next wholeEnd.
      // Let's recount.
      sentenceCount = 0;
      let i = s;
      while (i <= e) {
        // Find start of sentence
        while (i <= e && !clauses[i].wholeStart) i++;
        if (i > e) break;
        // Find end of sentence
        let j = i;
        while (j <= e && !clauses[j].wholeEnd) j++;
        if (j <= e) {
          sentenceCount++;
          i = j + 1;
        } else {
          // Incomplete sentence at end
          sentenceCount++;
          break;
        }
      }

      if (sentenceCount > 1) {
        const len = e - s + 1;
        if (len > bestLen) {
          bestLen = len;
          bestRunIdx = r;
        }
      }
    }

    if (bestRunIdx !== -1) {
      const [s, e] = runs[bestRunIdx];
      // Remove last sentence from this run
      // Find the start of the last sentence
      let lastSentStart = s;
      let i = s;
      while (i <= e) {
        while (i <= e && !clauses[i].wholeStart) i++;
        if (i > e) break;
        lastSentStart = i;
        let j = i;
        while (j <= e && !clauses[j].wholeEnd) j++;
        if (j <= e) {
          i = j + 1;
        } else {
          break;
        }
      }
      // Remove clauses from lastSentStart to e
      const newResult = [];
      for (let k = 0; k < result.length; k++) {
        const idx = result[k];
        if (idx >= s && idx <= e && idx >= lastSentStart) {
          continue;
        }
        newResult.push(idx);
      }
      result = newResult;
      continue;
    }

    // (b) otherwise, if there is more than one run, remove the last run
    if (runs.length > 1) {
      const [s, e] = runs[runs.length - 1];
      const newResult = [];
      for (let k = 0; k < result.length; k++) {
        const idx = result[k];
        if (idx >= s && idx <= e) continue;
        newResult.push(idx);
      }
      result = newResult;
      continue;
    }

    // (c) otherwise remove the last sentence of the only run
    if (runs.length === 1) {
      const [s, e] = runs[0];
      // Find start of last sentence
      let lastSentStart = s;
      let i = s;
      while (i <= e) {
        while (i <= e && !clauses[i].wholeStart) i++;
        if (i > e) break;
        lastSentStart = i;
        let j = i;
        while (j <= e && !clauses[j].wholeEnd) j++;
        if (j <= e) {
          i = j + 1;
        } else {
          break;
        }
      }
      // Check if this is the very last remaining sentence
      // If the run has only one sentence, we can't remove it
      let sentenceCount = 0;
      i = s;
      while (i <= e) {
        while (i <= e && !clauses[i].wholeStart) i++;
        if (i > e) break;
        sentenceCount++;
        let j = i;
        while (j <= e && !clauses[j].wholeEnd) j++;
        if (j <= e) {
          i = j + 1;
        } else {
          break;
        }
      }
      if (sentenceCount <= 1) {
        break; // Never remove the very last remaining sentence
      }
      // Remove clauses from lastSentStart to e
      const newResult = [];
      for (let k = 0; k < result.length; k++) {
        const idx = result[k];
        if (idx >= s && idx <= e && idx >= lastSentStart) {
          continue;
        }
        newResult.push(idx);
      }
      result = newResult;
      continue;
    }

    break;
  }

  // 3. While pieceSeconds < min
  while (pieceSeconds(result, clauses) < opts.min) {
    if (result.length === 0) {
      // Try to add the first sentence?
      // The spec says "add the sentence that directly follows the last chosen clause"
      // If no clauses chosen, there is no last chosen clause.
      // Let's assume we can't add anything if result is empty.
      break;
    }
    const lastIdx = result[result.length - 1];
    // Find the sentence that directly follows the last chosen clause
    // The last chosen clause is part of a sentence. We need the NEXT sentence.
    // Find the end of the current sentence
    let currentSentEnd = lastIdx;
    while (currentSentEnd < clauses.length - 1 && !clauses[currentSentEnd].wholeEnd) {
      currentSentEnd++;
    }
    // The next sentence starts after currentSentEnd
    let nextSentStart = currentSentEnd + 1;
    if (nextSentStart >= clauses.length) break;

    // Find the end of the next sentence
    let nextSentEnd = nextSentStart;
    while (nextSentEnd < clauses.length - 1 && !clauses[nextSentEnd].wholeEnd) {
      nextSentEnd++;
    }

    // Check if all clauses in this sentence are allowed
    let allAllowed = true;
    for (let i = nextSentStart; i <= nextSentEnd; i++) {
      if (!opts.allowed(i)) {
        allAllowed = false;
        break;
      }
    }
    if (!allAllowed) break;

    // Check if result stays <= max
    const newResult = [...result];
    for (let i = nextSentStart; i <= nextSentEnd; i++) {
      newResult.push(i);
    }
    if (pieceSeconds(newResult, clauses) > opts.max) break;

    result = newResult;
  }

  return result;
}

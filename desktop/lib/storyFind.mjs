const PROMISE_RE = /\b(?:you(?:'ll| will| should| would| are going to|'re going to|'re gonna| can expect)|it(?:'ll| will| should| is going to|'s going to|'s gonna))\b|\bshould (?:notice|see|smell)\b/i;

/** True when the words promise what will happen ("you'll notice", "it should") instead of saying what did happen. A promise is never Proof. */
export function isPromise(words) {
  if (typeof words !== "string") {
    words = "";
  }
  return PROMISE_RE.test(words);
}

export function sentences(marked) {
  if (!marked || marked.length === 0) return [];
  const result = [];
  let current = {
    start: marked[0].start,
    end: marked[0].end,
    text: marked[0].text,
    allowed: marked[0].allowed,
  };

  for (let i = 1; i < marked.length; i++) {
    const clause = marked[i];
    const gap = clause.start - current.end;
    const endsWithPunctuation = /[.!?]$/.test(current.text.trim());
    
    if (!endsWithPunctuation && gap < 0.6) {
      current.text += " " + clause.text;
      current.end = clause.end;
      current.allowed = current.allowed && clause.allowed;
    } else {
      result.push(current);
      current = {
        start: clause.start,
        end: clause.end,
        text: clause.text,
        allowed: clause.allowed,
      };
    }
  }
  result.push(current);
  return result;
}

export function findStory(marked, opening) {
  const allSentences = sentences(marked);
  
  // Filter candidates: allowed, ends with . or !, length <= 10s, no overlap with opening
  const candidates = allSentences.filter(s => {
    if (!s.allowed) return false;
    if (!/[.!]$/.test(s.text.trim())) return false;
    if (s.end - s.start > 10) return false;
    if (opening && s.start < opening.end && s.end > opening.start) return false;
    return true;
  });

  let Why = null;
  let Proof = null;
  let Ending = null;
  const used = new Set();

  // Find Why
  const whyCandidates = candidates.filter(s => {
    const text = s.text;
    const p1 = /\b(fan|filter|pre ?-?filter|filtration|media|carbon|zeolite|cartridge)\b/i;
    const p2 = /\b(has|have|comes with|contains|there is|there's)\b/i;
    return p1.test(text) && p2.test(text);
  });

  if (whyCandidates.length > 0) {
    // Count matches of first pattern
    const p1 = /\b(fan|filter|pre ?-?filter|filtration|media|carbon|zeolite|cartridge)\b/gi;
    let bestCount = -1;
    let bestStart = Infinity;
    let bestCandidate = null;

    for (const s of whyCandidates) {
      const matches = s.text.match(p1);
      const count = matches ? matches.length : 0;
      if (count > bestCount || (count === bestCount && s.start < bestStart)) {
        bestCount = count;
        bestStart = s.start;
        bestCandidate = s;
      }
    }
    Why = bestCandidate;
    if (Why) used.add(Why);
  }

  // Find Proof

  const proofCandidates1 = candidates.filter(s => {
    if (used.has(s)) return false;
    const text = s.text;
    if (isPromise(text)) return false;
    const p1 = /\b(noticeable|noticed)\b/i;
    const p2 = /\b(everyone|everybody|family|husband|wife|partner|guests?|roommates?|people|household)\b/i;
    return p1.test(text) && p2.test(text);
  });

  if (proofCandidates1.length > 0) {
    proofCandidates1.sort((a, b) => a.start - b.start);
    Proof = proofCandidates1[0];
    used.add(Proof);
  } else {
    const proofCandidates2 = candidates.filter(s => {
      if (used.has(s)) return false;
      const text = s.text;
      if (isPromise(text)) return false;
      const p = /\b(noticeable|noticed|difference)\b/i;
      return p.test(text);
    });
    if (proofCandidates2.length > 0) {
      proofCandidates2.sort((a, b) => a.start - b.start);
      Proof = proofCandidates2[0];
      used.add(Proof);
    } else {
      const proofCandidates3 = candidates.filter(s => {
        if (used.has(s)) return false;
        const text = s.text;
        if (isPromise(text)) return false;
        const patterns = [
          /\b(?:was|were) (?:very |really |so )?surprised\b/i,
          /\b(?:can't|cannot|couldn't|can not) (?:even )?(?:smell|tell)\b/i,
          /\b(?:smell|odou?r|stink) (?:is|was|has) (?:completely )?gone\b/i,
          /\bused to (?:stink|smell)\b/i,
          /\bno (?:more |longer )?(?:a )?(?:smell|odou?r)\b/i,
          /\bit(?:'s| has) been .*\b(?:days?|weeks?|months?)\b/i,
          /\bwe(?:'ve| have) had it\b/i
        ];
        return patterns.some(p => p.test(text));
      });
      if (proofCandidates3.length > 0) {
        proofCandidates3.sort((a, b) => a.start - b.start);
        Proof = proofCandidates3[0];
        used.add(Proof);
      }
    }
  }

  // Find Ending
  const endingCandidates = candidates.filter(s => {
    if (used.has(s)) return false;
    const text = s.text;
    const p1 = /\b(overall|impressed|recommend|happy with|worth it|love (it|this))\b/i;
    const p2 = /\b(if|not|wouldn't|won't|don't|but)\b/i;
    return p1.test(text) && !p2.test(text);
  });

  if (endingCandidates.length > 0) {
    // Prefer ones with "overall"
    const withOverall = endingCandidates.filter(s => /\boverall\b/i.test(s.text));
    const pool = withOverall.length > 0 ? withOverall : endingCandidates;
    
    // Ties latest
    pool.sort((a, b) => b.start - a.start);
    Ending = pool[0];
  }

  return { Why, Proof, Ending };
}

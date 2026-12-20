/**
 * @typedef {{ n: number, start: number, end: number, text: string, allowed: boolean, canOpen: boolean }} Marked
 * @typedef {{ start: number, end: number, words: string, label?: string }} Piece
 * @typedef {{ id: string, label: string, state: string, note: string }} Check
 * @typedef {{ start: number, end: number, words: string, why: string, pieces: Piece[], checks: Check[], screenWords: string }} Picked
 */

/**
 * Returns the ONE clause that makes the best opening, or null.
 * @param {Marked[]} marked
 * @returns {Marked | null}
 */
export function worksLine(marked) {
  if (!Array.isArray(marked)) return null;

  const qualifying = [];
  for (const c of marked) {
    if (!c.allowed || !c.canOpen) continue;
    const trimmed = c.text.trim();
    // Ends with . or ! (optionally followed by a closing quote), not with ?
    if (!/[.!]["']?$/.test(trimmed) || trimmed.endsWith("?")) continue;
    // Lasts at most 10 seconds
    if (c.end - c.start > 10) continue;
    // Names the product
    if (!/\b(purifier|purified air|purrified air)\b/i.test(trimmed)) continue;
    // Says it works
    if (!/\b(works|worked|stops|stopped|removes|removed|eliminates|eliminated|eliminate|remove|stop|gets rid of|got rid of|takes care of|took care of|neutralizes|neutralized)\b/i.test(trimmed)) continue;
    // Not a hedge or a plan
    if (/\b(intended|designed|meant|supposed|if|not|never|whether|might|may|hope|hopefully|wasn't|doesn't|didn't|isn't|won't|can't)\b/i.test(trimmed)) continue;
    if (/\b(wasn’t|doesn’t|didn’t|isn’t|won’t|can’t)\b/i.test(trimmed)) continue;
    qualifying.push(c);
  }

  if (qualifying.length === 0) return null;

  // Prefer one containing "works" or "worked"
  const worksPref = qualifying.find((c) => /\b(works|worked)\b/i.test(c.text));
  if (worksPref) return worksPref;

  // Otherwise the earliest
  return qualifying[0];
}

/**
 * True when the text names the product (purifier / purified air / purrified air / air filter).
 * @param {string} text
 * @returns {boolean}
 */
export function namesProduct(text) {
  return /\b(purifier|purified air|purrified air|air filter)\b/i.test(text);
}

/** Names the product, as the pick card's rule counts it (src/lib/coach/ruleCheck.ts, "opening"). Keep the two the same. */
export function ruleProduct(text) {
  return /purrified|purifier|filter|this (little )?(thing|unit|device)/i.test(text);
}

/** Says the product works, as the pick card's rule counts it (same file). Keep the two the same. */
export function saysWorks(text) {
  return /\b(works|worked|stops|stopped|removes|removed|eliminates|eliminated|gets rid of|got rid of|takes care of|took care of|neutralizes|neutralized|gone|no more)\b/i.test(text);
}

/** True when the opening has nothing the rule asks for (no product, no result), so a line that names the product is worth looking for. */
export function needsNameLine(words) {
  const text = typeof words === "string" ? words : "";
  return !ruleProduct(text) && !saysWorks(text);
}

/**
 * Returns the EARLIEST clause that names the product (weaker fallback for worksLine).
 * @param {Marked[]} marked
 * @returns {Marked | null}
 */
export function nameLine(marked) {
  if (!Array.isArray(marked)) return null;

  for (const c of marked) {
    if (!c.allowed || !c.canOpen) continue;
    const trimmed = c.text.trim();
    // Ends with . or ! (optionally followed by a closing quote), not with ?
    if (!/[.!]["']?$/.test(trimmed) || trimmed.endsWith("?")) continue;
    // Lasts at most 10 seconds
    if (c.end - c.start > 10) continue;
    // Names the product (with air filter added)
    if (!namesProduct(trimmed)) continue;
    // Not a hedge or a plan
    if (/\b(intended|designed|meant|supposed|if|not|never|whether|might|may|hope|hopefully|wasn't|doesn't|didn't|isn't|won't|can't)\b/i.test(trimmed)) continue;
    if (/\b(wasn’t|doesn’t|didn’t|isn’t|won’t|can’t)\b/i.test(trimmed)) continue;
    return c;
  }

  return null;
}

/**
 * The best opening the video's own lines can give, or null. `marked` is the video's clauses in time order.
 * @param {Marked[]} marked
 * @returns {{ line: Marked, kind: "line" | "pair" | "result" } | null}
 */
export function resultOpening(marked) {
  if (!Array.isArray(marked) || marked.length === 0) return null;

  const HEDGE_RE = /\b(intended|designed|meant|supposed|if|not|never|whether|might|may|hope|hopefully|wasn't|doesn't|didn't|isn't|won't|wasn’t|doesn’t|didn’t|isn’t|won’t)\b/i;
  const isHedge = (text) => HEDGE_RE.test(text);
  const canEnd = (text) => {
    const trimmed = text.trim();
    return /[.!]["']?$/.test(trimmed) && !trimmed.endsWith("?");
  };
  const isWorksClause = (text) => saysWorks(text) && !isHedge(text);

  // Tier 1: kind "line"
  for (const c of marked) {
    if (!c.allowed || !c.canOpen) continue;
    if (!canEnd(c.text)) continue;
    if (c.end - c.start > 10) continue;
    if (!ruleProduct(c.text)) continue;
    if (!isWorksClause(c.text)) continue;
    return { line: c, kind: "line" };
  }

  // Tier 2: kind "pair"
  for (let i = 0; i < marked.length - 1; i++) {
    const a = marked[i];
    const b = marked[i + 1];
    if (!a.allowed || !b.allowed) continue;
    if (!a.canOpen) continue;
    if (a.text.trim().endsWith("?")) continue;
    if (!canEnd(b.text)) continue;
    if (b.start - a.end > 1.5) continue;
    if (b.end - a.start > 10) continue;
    if (!ruleProduct(a.text + " " + b.text)) continue;
    if (!isWorksClause(a.text) && !isWorksClause(b.text)) continue;
    if (isHedge(a.text) || isHedge(b.text)) continue;
    const line = {
      n: a.n,
      start: a.start,
      end: b.end,
      text: a.text.trim() + " " + b.text.trim(),
      allowed: true,
      canOpen: true,
    };
    return { line, kind: "pair" };
  }

  // Tier 3: kind "result"
  for (let i = 0; i < marked.length; i++) {
    const clause = marked[i];
    if (!clause.allowed || !clause.canOpen) continue;
    if (!canEnd(clause.text)) continue;
    if (clause.end - clause.start > 10) continue;
    if (!isWorksClause(clause.text)) continue;

    const c = marked[i + 1];
    if (
      c &&
      c.allowed &&
      canEnd(c.text) &&
      !isHedge(c.text) &&
      c.start - clause.end <= 1.5 &&
      c.end - clause.start <= 10
    ) {
      const line = {
        n: clause.n,
        start: clause.start,
        end: c.end,
        text: clause.text.trim() + " " + c.text.trim(),
        allowed: true,
        canOpen: true,
      };
      return { line, kind: "result" };
    }

    return { line: clause, kind: "result" };
  }

  return null;
}

/**
 * Pure function: never mutates its input.
 * @param {Picked} pick
 * @param {Marked[]} marked
 * @param {number} max
 * @param {Marked} [line]
 * @returns {Picked}
 */
export function openOnWorksLine(pick, marked, max, line) {
  const clause = line || worksLine(marked);
  if (!clause) return pick;

  // Copy pieces
  let pieces = pick.pieces.map((p) => ({ ...p }));

  // Create the hook piece
  const hookPiece = {
    start: clause.start,
    end: clause.end,
    words: clause.text.trim(),
  };

  // Find overlapping pieces and replace them
  const newPieces = [];
  let hookInserted = false;

  for (const p of pieces) {
    // Check if p overlaps with the clause
    const overlaps = p.start < clause.end && p.end > clause.start;

    if (!overlaps) {
      newPieces.push(p);
      continue;
    }

    // Calculate shared time
    const shared = Math.min(p.end, clause.end) - Math.max(p.start, clause.start);

    if (shared <= 0.6) {
      // Keep the piece with all its words, just adjust edges to avoid overlap
      let newStart = p.start;
      let newEnd = p.end;
      if (p.start < clause.end && p.end > clause.start) {
        if (p.start < clause.start) {
          newEnd = clause.start;
        } else {
          newStart = clause.end;
        }
      }
      newPieces.push({ ...p, start: newStart, end: newEnd });
      continue;
    }

    // Piece really holds the sentence. Split it.
    
    // Remainder before
    const beforeClauses = marked.filter((m) => m.end <= clause.start && m.start >= p.start && m.end > p.start);
    if (beforeClauses.length > 0) {
      const firstClause = beforeClauses[0];
      const lastClause = beforeClauses[beforeClauses.length - 1];
      const words = beforeClauses.map(c => c.text.trim()).join(" ");
      newPieces.push({
        start: firstClause.start,
        end: lastClause.end,
        words: words,
        label: p.label,
      });
    }

    // Insert the hook piece in time order
    if (!hookInserted) {
      newPieces.push(hookPiece);
      hookInserted = true;
    }

    // Remainder after
    const afterClauses = marked.filter((m) => m.start >= clause.end && m.end <= p.end && m.start < p.end);
    if (afterClauses.length > 0) {
      const firstClause = afterClauses[0];
      const lastClause = afterClauses[afterClauses.length - 1];
      const words = afterClauses.map(c => c.text.trim()).join(" ");
      newPieces.push({
        start: firstClause.start,
        end: lastClause.end,
        words: words,
        label: undefined, // Label usually goes to the first piece or hook
      });
    }
  }

  // If hook wasn't inserted yet (e.g., it's the earliest piece), insert it at the beginning
  if (!hookInserted) {
    newPieces.unshift(hookPiece);
  }

  // Sort by start time to ensure time order
  newPieces.sort((a, b) => a.start - b.start);

  // Pad pieces exactly like parsePiecesReply
  for (let i = 0; i < newPieces.length; i++) {
    const prevPiece = i > 0 ? newPieces[i - 1] : null;
    const nextPiece = i < newPieces.length - 1 ? newPieces[i + 1] : null;

    const unpaddedStart = newPieces[i].start;
    const unpaddedEnd = newPieces[i].end;

    let padStart = prevPiece ? Math.max(prevPiece.end, unpaddedStart - 0.15) : unpaddedStart - 0.15;
    newPieces[i].start = Math.min(padStart, unpaddedStart);

    let padEnd = nextPiece ? Math.min(nextPiece.start, unpaddedEnd + 0.15) : unpaddedEnd + 0.15;
    newPieces[i].end = Math.max(padEnd, unpaddedEnd);
  }

  // Drop non-hook pieces if total > max, keeping at least 2 pieces
  let total = newPieces.reduce((sum, p) => sum + (p.end - p.start), 0);
  while (total > max && newPieces.length > 2) {
    // Find the longest non-hook piece
    let longestIdx = -1;
    let longestLen = -1;
    for (let i = 0; i < newPieces.length; i++) {
      const p = newPieces[i];
      if (p === hookPiece) continue;
      const len = p.end - p.start;
      if (len > longestLen) {
        longestLen = len;
        longestIdx = i;
      }
    }
    if (longestIdx === -1) break;
    newPieces.splice(longestIdx, 1);
    total = newPieces.reduce((sum, p) => sum + (p.end - p.start), 0);
  }

  // Determine if hook is first piece
  const hookIsFirst = newPieces[0] === hookPiece;

  // Apply labels
  if (hookIsFirst) {
    hookPiece.label = "Opening";
    for (const p of newPieces) {
      if (p !== hookPiece && p.label === "Hook") {
        delete p.label;
      }
    }
  } else {
    hookPiece.label = "Hook";
    for (const p of newPieces) {
      if (p !== hookPiece && p.label === "Hook") {
        delete p.label;
      }
    }
    // First piece must not keep "Opening"
    const firstPiece = newPieces[0];
    if (firstPiece.label === "Opening") {
      const hasWhy = newPieces.some((p, i) => i > 0 && p.label === "Why");
      if (!hasWhy) {
        firstPiece.label = "Why";
      } else {
        delete firstPiece.label;
      }
    }
  }

  // Fix duplicate "Opening" labels: only the first piece may keep "Opening"
  const fixedPieces = newPieces.map((p, i) => {
    if (i > 0 && p.label === "Opening") {
      return { ...p, label: "Why" };
    }
    return p;
  });

  // Recompute pick properties
  const start = newPieces.length > 0 ? newPieces[0].start : 0;
  const end = newPieces.length > 0 ? newPieces[newPieces.length - 1].end : 0;
  const words = newPieces.map((p) => p.words).join(" … ");

  // Update checks
  let checks = Array.isArray(pick.checks) ? pick.checks.map((c) => ({ ...c })) : [];
  const lengthCheck = checks.find((c) => c.id === "length");
  if (lengthCheck) {
    if (total > max) {
      lengthCheck.state = "fail";
    } else if (total >= 15) {
      lengthCheck.state = "pass";
    } else {
      lengthCheck.state = "fail";
    }
  }
  const openingCheck = checks.find((c) => c.id === "opening");
  if (openingCheck) {
    openingCheck.state = "pass";
    openingCheck.note = "";
  }

  return {
    ...pick,
    start,
    end,
    words,
    pieces: fixedPieces,
    checks,
  };
}

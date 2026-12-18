import { findStory } from "./storyFind.mjs";

export function ensureStory(pick, marked, max, fill) {
  const pieces = pick.pieces.map(p => ({ ...p }));
  const opening = pieces.find(p => p.label === "Hook") || pieces[0];
  
  let { Why, Proof, Ending } = findStory(marked, opening);

  if (fill) {
    if (!Why && fill.Why && fill.Why.allowed !== false) Why = fill.Why;
    if (!Proof && fill.Proof && fill.Proof.allowed !== false) Proof = fill.Proof;
    if (!Ending && fill.Ending && fill.Ending.allowed !== false) Ending = fill.Ending;
  }
  
  if (!Why && !Proof && !Ending) {
    return pick;
  }

  if (Proof && Ending && Ending.start < Proof.start) {
    Ending = null;
  }

  const newPieces = [];
  if (Why) newPieces.push({ start: Math.max(0, Why.start - 0.15), end: Why.end + 0.15, words: Why.text, label: "Why" });
  if (Proof) newPieces.push({ start: Math.max(0, Proof.start - 0.15), end: Proof.end + 0.15, words: Proof.text, label: "Proof" });
  if (Ending) newPieces.push({ start: Math.max(0, Ending.start - 0.15), end: Ending.end + 0.15, words: Ending.text, label: "Ending" });

  const newLabels = new Set(newPieces.map(p => p.label));
  
  // Remove labels from old pieces that are being added
  for (const p of pieces) {
    if (p.label && newLabels.has(p.label)) {
      delete p.label;
    }
  }

  // Merge new pieces with existing, handling overlaps
  const allPieces = [...pieces];
  
  for (const np of newPieces) {
    for (let i = 0; i < allPieces.length; i++) {
      const op = allPieces[i];
      // Skip opening piece for dropping logic
      if (op === opening) continue;
      
      const shared = Math.min(op.end, np.end) - Math.max(op.start, np.start);
      if (shared > 0.6) {
        // Drop existing non-opening piece
        allPieces.splice(i, 1);
        i--;
      } else if (shared > 0) {
        // Adjust edges
        if (op.start < np.start) {
          op.end = np.start;
        } else {
          op.start = np.end;
        }
      }
    }
    allPieces.push(np);
  }

  allPieces.sort((a, b) => a.start - b.start);

  // If Ending added, drop non-opening pieces starting after it
  if (Ending) {
    const endingStart = Math.max(0, Ending.start - 0.15);
    for (let i = allPieces.length - 1; i >= 0; i--) {
      const p = allPieces[i];
      if (p === opening) continue;
      if (p.start > endingStart) {
        allPieces.splice(i, 1);
      }
    }
  }

  // Trim to max length
  let total = allPieces.reduce((sum, p) => sum + (p.end - p.start), 0);
  while (total > max && allPieces.length > 2) {
    let idxToDrop = -1;
    
    // Find longest non-opening, non-new piece
    let bestIdx = -1;
    let bestLen = -1;
    for (let i = 0; i < allPieces.length; i++) {
      const p = allPieces[i];
      if (p === opening) continue;
      if (newPieces.includes(p)) continue;
      if (p.label === "Ending") continue;
      
      const len = p.end - p.start;
      if (len > bestLen) {
        bestLen = len;
        bestIdx = i;
      }
    }

    if (bestIdx !== -1) {
      idxToDrop = bestIdx;
    } else {
      // Drop Why
      const whyIdx = allPieces.findIndex(p => p.label === "Why");
      if (whyIdx !== -1) {
        idxToDrop = whyIdx;
      } else {
        // Drop Proof
        const proofIdx = allPieces.findIndex(p => p.label === "Proof");
        if (proofIdx !== -1) {
          idxToDrop = proofIdx;
        }
      }
    }

    if (idxToDrop === -1) break;
    
    allPieces.splice(idxToDrop, 1);
    total = allPieces.reduce((sum, p) => sum + (p.end - p.start), 0);
  }

  const start = allPieces.length > 0 ? allPieces[0].start : 0;
  const end = allPieces.length > 0 ? allPieces[allPieces.length - 1].end : 0;
  const words = allPieces.map(p => p.words).join(" … ");

  if (opening !== allPieces[0]) {
    opening.label = "Hook";
  }

  let checks = Array.isArray(pick.checks) ? pick.checks.map(c => ({ ...c })) : [];
  const lengthCheck = checks.find(c => c.id === "length");
  if (lengthCheck) {
    if (total > max) {
      lengthCheck.state = "fail";
    } else if (total >= 15) {
      lengthCheck.state = "pass";
    } else {
      lengthCheck.state = "fail";
    }
  }

  return {
    ...pick,
    pieces: allPieces,
    start,
    end,
    words,
    checks
  };
}

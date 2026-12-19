import { Word, Span, textOf } from "./editPiece";
import { statesResult } from "./statesResult";

export interface Choice {
  start: number;
  end: number;
  words: string;
  note: string;
  cuts?: { start: number; end: number }[];
}

const CLAIM = /eradicat|any equal/i;
const PRICE = /\$|\bdollars?\b|\bcosts?\b[^.]*\d/i;
const HEALTH = /antimicrobial|allerg|asthma|\bcure|\bgerms?\b|\bbacteria\b|\bbacterial\b|\bmicroorganisms?\b|\bmicro-organisms?\b|\bmicrobes?\b|\bvirus\b|\bviruses\b|\bantibacterial\b|\bantiviral\b|\bdisinfect(?:s|ing)?\b|\bsanitize(?:s|ing)?\b|\bsterilize(?:s)?\b/i;

export function sectionChoices(
  words: Word[],
  name: string,
  used: { start: number; end: number }[],
  limit = 2,
  extraBanned: string[] = [],
  proofLines?: { start: number; end: number; words: string }[]
): Choice[] {
  if (words.length === 0) return [];

  // Check if any word in the list ends with punctuation (optionally followed by a closing quote)
  const hasEndPunctuation = words.some(w => /[.!?]["']?$/.test(w.text));

  // 1. Group words into sentences
  const sentences: { start: number; end: number; words: Word[] }[] = [];
  let current: Word[] = [];
  
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    current.push(w);
    
    const isEnd = /[.!?]$/.test(w.text);
    const nextGap = i < words.length - 1 ? words[i + 1].start - w.end : Infinity;
    
    let endsSentence = false;
    if (hasEndPunctuation) {
      if (isEnd || nextGap >= 2.5) {
        endsSentence = true;
      }
    } else {
      if (isEnd || nextGap >= 1.0) {
        endsSentence = true;
      }
    }
    
    if (endsSentence) {
      if (current.length > 0) {
        sentences.push({
          start: current[0].start,
          end: current[current.length - 1].end,
          words: current,
        });
      }
      current = [];
    }
  }
  if (current.length > 0) {
    sentences.push({
      start: current[0].start,
      end: current[current.length - 1].end,
      words: current,
    });
  }

  // 2. Generate candidates
  let candidates: { start: number; end: number; words: string; note: string }[] = [];
  
  for (const sent of sentences) {
    const rawDuration = sent.end - sent.start;
    let gapSum = 0;
    for (let i = 0; i < sent.words.length - 1; i++) {
      const gap = sent.words[i + 1].start - sent.words[i].end;
      if (gap >= 1.0) {
        gapSum += gap - 0.3;
      }
    }
    const duration = rawDuration - gapSum;
    const text = sent.words.map(w => w.text).join(" ");
    
    // Whole sentence candidate (max 10s, min 1.5s, raw max 16s)
    if (duration <= 10.0 && duration >= 1.5 && rawDuration <= 16.0) {
      candidates.push({ start: sent.start, end: sent.end, words: text, note: "" });
    }
    
    // Tail candidate if it matches CLAIM
    if (CLAIM.test(text)) {
      // Find last "but" or "then" before the claim
      let lastButThenIdx = -1;
      for (let i = 0; i < sent.words.length; i++) {
        const t = sent.words[i].text.toLowerCase();
        if (t === "but" || t === "then") {
          lastButThenIdx = i;
        }
      }
      
      if (lastButThenIdx !== -1 && lastButThenIdx < sent.words.length - 1) {
        const tailWords = sent.words.slice(lastButThenIdx + 1);
        const tailStart = tailWords[0].start;
        const tailEnd = tailWords[tailWords.length - 1].end;
        const tailText = tailWords.map(w => w.text).join(" ");
        
        if (tailEnd - tailStart <= 10.0 && tailEnd - tailStart >= 1.5) {
          candidates.push({ start: tailStart, end: tailEnd, words: tailText, note: "starts mid-sentence" });
        }
      }
    }
  }

  const proofSet = new Set<string>();
  if (name === "Proof" && proofLines && proofLines.length > 0) {
    for (const pl of proofLines) {
      if (pl.end - pl.start <= 16) {
        proofSet.add(`${pl.start}-${pl.end}`);
        candidates = candidates.filter(c => {
          const overlap = Math.min(c.end, pl.end) - Math.max(c.start, pl.start);
          const shorter = Math.min(c.end - c.start, pl.end - pl.start);
          return overlap <= shorter / 2;
        });
        candidates.push({ start: pl.start, end: pl.end, words: pl.words, note: "" });
      }
    }
  }

  // 3. Filter candidates
  const filtered = candidates.filter(c => {
    if (PRICE.test(c.words)) return false;
    if (HEALTH.test(c.words)) return false;
    
    if (hasEndPunctuation && !proofSet.has(`${c.start}-${c.end}`)) {
      const lastWord = c.words.trim().split(/\s+/).pop() || "";
      if (!/[.!?]["']?$/.test(lastWord)) {
        return false;
      }
    }
    
    for (const banned of extraBanned) {
      if (!banned) continue;
      const escaped = banned.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`\\b${escaped}\\b`, "i");
      if (re.test(c.words)) return false;
    }
    
    for (const u of used) {
      const overlap = Math.min(c.end, u.end) - Math.max(c.start, u.start);
      if (overlap > 0.6) return false;
    }
    return true;
  });

  // 4. Score candidates
  const scored = filtered.map(c => {
    let score = 0;
    const notes: string[] = [];
    if (c.note) notes.push(c.note);
    
    const text = c.words;
    const P = /purifier|purified air|purrified air/i.test(text);
    
    if (name === "Opening") {
      if (P && /\b(works|eliminate\w*|removes|stops)\b/i.test(text)) {
        score = 3;
      } else if (/\b(surprised|results)\b/i.test(text)) {
        score = 2;
        if (!P) notes.push("doesn't name the product");
      } else if (/\b(recommendation|odou?r)\b/i.test(text)) {
        score = 1;
        notes.push("doesn't say it works");
      }
    } else if (name === "How it works") {
      const matches = text.match(/\b(fan|filter|pre ?-?filter|filtration|media|carbon|zeolite|sack|plugs?)\b/gi);
      score = matches ? matches.length : 0;
    } else if (name === "Proof") {
      if (proofSet.has(`${c.start}-${c.end}`)) {
        score = 4;
      } else if (/\b(?:you(?:'ll| will| should| would| are going to|'re going to|'re gonna| can expect)|it(?:'ll| will| should| is going to|'s going to|'s gonna))\b|\bshould (?:notice|see|smell)\b/i.test(text)) {
        score = 0;
      } else if (/\b(noticeable|noticed)\b/i.test(text) && !/\bnot\b/i.test(text)) {
        score = 3;
      } else if (/eradicat/i.test(text)) {
        score = 3;
        notes.push("claim: promises total removal");
      } else if (/\b(surprised|results|difference)\b/i.test(text) || /\b(?:can't|cannot|couldn't) (?:even )?(?:smell|tell)\b|\b(?:smell|odou?r|stink) (?:is|was|has) (?:completely )?gone\b|\bused to (?:stink|smell)\b|\bwe(?:'ve| have) had it\b/i.test(text)) {
        score = 2;
      } else if (/\bcats?\b/i.test(text) && /\b(okay|fine|bothered)\b/i.test(text)) {
        score = 1;
        notes.push("not about the smell");
      } else if (statesResult(text)) {
        score = 2;
      }
    } else if (name === "Ending") {
      if (/\boverall\b/i.test(text) && /\b(impressed|recommend)\b/i.test(text)) {
        score = 3;
      } else if (/any equal/i.test(text)) {
        score = 2;
        notes.push("claim: compares with every other purifier");
      } else if (/\b(guarantee|goes wrong|very simple)\b/i.test(text)) {
        score = 1;
        notes.push("not a verdict");
      }
    }
    
    return { ...c, score, note: notes.join(", ") };
  });

  let finalScored = scored;
  if (name === "Proof") {
    finalScored = scored.filter(c => c.score > 0 || CLAIM.test(c.words));
  }

  // 5. Sort and select
  finalScored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.start - b.start;
  });

  const result: Choice[] = [];
  for (const c of finalScored) {
    if (result.length >= limit) break;
    
    let overlaps = false;
    for (const r of result) {
      if (Math.min(c.end, r.end) - Math.max(c.start, r.start) > 0) {
        overlaps = true;
        break;
      }
    }
    
    if (!overlaps) {
      result.push({ start: c.start, end: c.end, words: c.words, note: c.note });
    }
  }
  
  return result;
}

export const choiceKey = (c: { start: number; end: number }) => `${c.start.toFixed(2)}-${c.end.toFixed(2)}`;

export function applyChoiceEdits(choices: Choice[], edits: Record<string, Span>, words: Word[]): (Choice & { key: string })[] {
  return choices.map(c => {
    const key = choiceKey(c);
    const edit = edits[key];
    if (edit) {
      return {
        ...c,
        key,
        start: edit.start,
        end: edit.end,
        cuts: edit.cuts,
        words: textOf(words, edit),
      };
    }
    return { ...c, key };
  });
}

export function swapPiece<T extends { start: number; end: number; words: string; label?: string }>(
  pieces: T[],
  index: number,
  choice: Choice,
  isOpening: boolean
): T[] {
  const newPieces = [...pieces];
  const old = newPieces[index];
  
  const updated: T = {
    ...old,
    start: choice.start,
    end: choice.end,
    words: choice.words,
    cuts: choice.cuts,
  };
  
  if (isOpening) {
    updated.label = "Hook";
  }
  
  newPieces[index] = updated;
  
  newPieces.sort((a, b) => a.start - b.start);
  
  return newPieces;
}

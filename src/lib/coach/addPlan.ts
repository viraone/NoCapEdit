import { quotesIn, findQuote, SourceWord } from "@/lib/coach/findQuote";

export function wantsAdd(message: string): boolean {
  const outside = message.replace(/"[^"]*"/g, "").replace(/“[^”]*”/g, "");
  if (/\b(add|insert|put in|include|bring back|where it goes)\b/i.test(outside)) return true;
  if (!outside.includes("?")) return true;
  return false;
}

export type ReelPiece = { start: number; end: number; inPoint: number; outPoint: number };
export type AddPlan =
  | { ok: true; start: number; end: number; at: number; after: string; text: string; words: SourceWord[]; missing: string[]; price: boolean }
  | { ok: false; why: string };

function parseTime(s: string): number | null {
  const m = s.match(/^(\d+):(\d{1,2})$/);
  if (!m) return null;
  return parseInt(m[1]) * 60 + parseInt(m[2]);
}

function parseTimeRange(msg: string): { start: number; end: number } | null {
  const re = /(\d+:\d{1,2})\s*(?:to|[-–])\s*(\d+:\d{1,2})/i;
  const m = msg.match(re);
  if (!m) return null;
  const s = parseTime(m[1]);
  const e = parseTime(m[2]);
  if (s === null || e === null) return null;
  return { start: s, end: e };
}

function parseAtTime(msg: string): number | null {
  // "at M:SS" not followed by " to", "-", "–" and another time
  const re = /\bat\s+(\d+:\d\d)(?!\d)(?!\s*(?:to|[-–])\s*\d+:\d\d)/i;
  const m = msg.match(re);
  if (!m) return null;
  return parseTime(m[1]);
}

function overlap(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  const lo = Math.max(aStart, bStart);
  const hi = Math.min(aEnd, bEnd);
  return Math.max(0, hi - lo);
}

function reelTimeForOriginal(t: number, pieces: ReelPiece[]): number | null {
  for (const p of pieces) {
    if (t >= p.inPoint && t <= p.outPoint) {
      return p.start + (t - p.inPoint);
    }
  }
  return null;
}

function nearestPieceEdge(t: number, pieces: ReelPiece[], threshold: number): number {
  const edges = [0, ...pieces.map(p => p.end)];
  let best = t;
  let bestDist = threshold + 1;
  for (const e of edges) {
    const d = Math.abs(t - e);
    if (d < bestDist) {
      bestDist = d;
      best = e;
    }
  }
  return bestDist <= threshold ? best : t;
}

export function planAdd(message: string, words: SourceWord[], pieces: ReelPiece[], videoSeconds: number): AddPlan {
  const quotes = quotesIn(message);
  const missing: string[] = [];
  // Each entry: { quote, first, last, msgIndex }
  const found: { quote: string; first: number; last: number; msgIndex: number }[] = [];

  for (let i = 0; i < quotes.length; i++) {
    const q = quotes[i];
    const loc = findQuote(words, q);
    if (!loc) {
      missing.push(q);
    } else {
      found.push({ quote: q, first: loc.first, last: loc.last, msgIndex: i });
    }
  }

  // Determine in-reel vs new for found quotes
  const quoteRanges = found.map(f => ({
    ...f,
    origStart: words[f.first].start,
    origEnd: words[f.last].end,
  }));

  const inReelFlags = quoteRanges.map(qr => {
    const rangeLen = qr.origEnd - qr.origStart;
    if (rangeLen <= 0) return true;
    let totalOverlap = 0;
    for (const p of pieces) {
      totalOverlap += overlap(qr.origStart, qr.origEnd, p.inPoint, p.outPoint);
    }
    return totalOverlap / rangeLen >= 0.6;
  });

  const newQuotes = quoteRanges.filter((_, i) => !inReelFlags[i]);
  const inReelQuotes = quoteRanges.filter((_, i) => inReelFlags[i]);

  // Step 3: drop nested new quotes, sort by start
  let newSorted = [...newQuotes].sort((a, b) => a.origStart - b.origStart);
  // Drop one whose range lies inside another new quote's range
  newSorted = newSorted.filter((q, i) => {
    for (let j = 0; j < newSorted.length; j++) {
      if (i === j) continue;
      const other = newSorted[j];
      if (other.origStart <= q.origStart && other.origEnd >= q.origEnd && (other.origStart < q.origStart || other.origEnd > q.origEnd)) {
        return false;
      }
    }
    return true;
  });

  let stretchStart: number;
  let stretchEnd: number;
  let stretchFirstWordIdx: number;
  let stretchLastWordIdx: number;

  if (newSorted.length > 0) {
    // Check contiguity: each next starts within 2s of previous end
    for (let i = 1; i < newSorted.length; i++) {
      if (newSorted[i].origStart - newSorted[i - 1].origEnd > 2) {
        return { ok: false, why: "Those lines come from different places in your video. Send one place at a time." };
      }
    }
    stretchStart = newSorted[0].origStart;
    stretchEnd = newSorted[newSorted.length - 1].origEnd;
    stretchFirstWordIdx = newSorted[0].first;
    stretchLastWordIdx = newSorted[newSorted.length - 1].last;
  } else {
    // Step 4: no new quotes
    const hasAdd = /\badd\b/i.test(message);
    const timeRange = parseTimeRange(message);
    if (hasAdd && timeRange) {
      const s = timeRange.start;
      const e = Math.min(timeRange.end, videoSeconds);
      const len = e - s;
      if (len < 0.5 || len > 60) {
        return { ok: false, why: "That time range does not fit your video." };
      }
      stretchStart = s;
      stretchEnd = e;
      // Find word indices for widening
      stretchFirstWordIdx = -1;
      stretchLastWordIdx = -1;
      for (let i = 0; i < words.length; i++) {
        if (words[i].start >= s && words[i].end <= e) {
          if (stretchFirstWordIdx === -1) stretchFirstWordIdx = i;
          stretchLastWordIdx = i;
        }
      }
      if (stretchFirstWordIdx === -1) {
        // No words in range, use raw times
        stretchFirstWordIdx = -1;
        stretchLastWordIdx = -1;
      }
    } else {
      if (quotes.length > 0 && missing.length === 0 && inReelQuotes.length === quotes.length) {
        return { ok: false, why: "Those lines are already in your reel." };
      }
      if (missing.length > 0) {
        return { ok: false, why: "I could not find those words in your video: " + missing.map(m => `"${m}"`).join(", ") };
      }
      return { ok: false, why: "Quote the line to add in double quotes, or write: add 1:02 to 1:11 at the end." };
    }
  }

  // Step 5: widen stretch (only for quote-derived stretches)
  if (newSorted.length > 0 && stretchFirstWordIdx >= 0 && stretchLastWordIdx >= 0) {
    const firstWord = words[stretchFirstWordIdx];
    const lastWord = words[stretchLastWordIdx];
    // start = first word start - 0.15, not before end of word before it, not below 0
    let newStart = firstWord.start - 0.15;
    if (stretchFirstWordIdx > 0) {
      const prevEnd = words[stretchFirstWordIdx - 1].end;
      newStart = Math.max(newStart, prevEnd);
    }
    newStart = Math.max(newStart, 0);
    // end = last word end + 0.25, not after next word start - 0.02, not past videoSeconds
    let newEnd = lastWord.end + 0.25;
    if (stretchLastWordIdx < words.length - 1) {
      const nextStart = words[stretchLastWordIdx + 1].start;
      newEnd = Math.min(newEnd, nextStart - 0.02);
    }
    newEnd = Math.min(newEnd, videoSeconds);
    stretchStart = newStart;
    stretchEnd = newEnd;
  }

  // Step 6: collect words and text
  const stretchWords = words.filter(w => w.start >= stretchStart - 0.05 && w.end <= stretchEnd + 0.05);
  const text = stretchWords.map(w => w.text).join(" ");

  // Step 7: determine `at`
  const reelEnd = pieces.length > 0 ? pieces[pieces.length - 1].end : 0;
  let at: number;

  const msgLower = message.toLowerCase();
  if (msgLower.includes("at the end")) {
    at = reelEnd;
  } else if (msgLower.includes("at the start") || msgLower.includes("at the beginning")) {
    at = 0;
  } else {
    const atTime = parseAtTime(message);
    if (atTime !== null && atTime <= reelEnd + 1) {
      at = nearestPieceEdge(atTime, pieces, 1.5);
    } else {
      // Step 7c: by quotes around it in message
      // Find first new quote's msgIndex, last new quote's msgIndex
      // new quotes dropped in step 3 still count as new here
      const newMsgIndices = newQuotes.map(q => q.msgIndex);
      const firstNewMsgIdx = newMsgIndices.length > 0 ? Math.min(...newMsgIndices) : Infinity;
      const lastNewMsgIdx = newMsgIndices.length > 0 ? Math.max(...newMsgIndices) : -Infinity;

      // In-reel quote that comes last in message before first new quote
      const beforeNew = inReelQuotes.filter(q => q.msgIndex < firstNewMsgIdx).sort((a, b) => b.msgIndex - a.msgIndex);
      if (beforeNew.length > 0) {
        const q = beforeNew[0];
        const rt = reelTimeForOriginal(q.origEnd, pieces);
        at = rt !== null ? rt : reelEnd;
      } else {
        // First in-reel quote after last new quote
        const afterNew = inReelQuotes.filter(q => q.msgIndex > lastNewMsgIdx).sort((a, b) => a.msgIndex - b.msgIndex);
        if (afterNew.length > 0) {
          const q = afterNew[0];
          const rt = reelTimeForOriginal(q.origStart, pieces);
          at = rt !== null ? rt : reelEnd;
        } else {
          at = reelEnd;
        }
      }
      at = nearestPieceEdge(at, pieces, 0.6);
    }
  }

  // Step 8: after
  let after = "";
  for (const p of pieces) {
    if (Math.abs(p.end - at) <= 0.05) {
      const pieceWords = words.filter(w => w.start >= p.inPoint - 0.05 && w.start < p.outPoint - 0.05);
      const last4 = pieceWords.slice(-4);
      after = last4.map(w => w.text).join(" ");
      break;
    }
  }

  // Step 9: price
  const price = /\$\s?\d|\b\d+\s?(dollars|bucks)\b|\bcosts?\b/i.test(text);

  return { ok: true, start: stretchStart, end: stretchEnd, at, after, text, words: stretchWords, missing, price };
}

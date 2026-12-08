export interface CaptionCue {
  start: number;
  end: number;
  text: string;
  words?: { text: string; start: number; end: number }[];
}

interface WordEntry {
  token: string;
  original: string;
  start: number;
  end: number;
  globalIndex: number;
}

function tokenize(text: string): string[] {
  const raw = text
    .toLowerCase()
    .replace(/'/g, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0);
  const out: string[] = [];
  for (const t of raw) {
    if (t === "im") {
      out.push("i", "am");
    } else {
      out.push(t);
    }
  }
  return out;
}

function getCaptionWords(cues: CaptionCue[]): WordEntry[] {
  const entries: WordEntry[] = [];
  let globalIndex = 0;
  for (const cue of cues) {
    if (cue.words && cue.words.length > 0) {
      for (const w of cue.words) {
        const tokens = tokenize(w.text);
        for (const token of tokens) {
          entries.push({ token, original: w.text, start: w.start, end: w.end, globalIndex: globalIndex++ });
        }
      }
    } else {
      const parts = cue.text.split(/\s+/).filter((p) => p.length > 0);
      const count = parts.length;
      if (count === 0) continue;
      const duration = cue.end - cue.start;
      const step = duration / count;
      for (let i = 0; i < count; i++) {
        const wStart = cue.start + i * step;
        const wEnd = cue.start + (i + 1) * step;
        const tokens = tokenize(parts[i]);
        for (const token of tokens) {
          entries.push({ token, original: parts[i], start: wStart, end: wEnd, globalIndex: globalIndex++ });
        }
      }
    }
  }
  return entries;
}

export function widenLine(
  cues: CaptionCue[],
  line: { start: number; end: number; text: string },
  sentence: string
): { start: number; end: number; text: string } {
  const sentenceTokens = tokenize(sentence);
  const captionWords = getCaptionWords(cues);
  
  // Find indices of words inside the line
  const insideIndices: number[] = [];
  for (let i = 0; i < captionWords.length; i++) {
    const w = captionWords[i];
    if (w.start >= line.start - 0.01 && w.end <= line.end + 0.01) {
      insideIndices.push(i);
    }
  }

  if (insideIndices.length === 0) return line;

  // Find first anchor inside
  let firstAnchorIdx = -1;
  let firstAnchorPos = -1;
  for (const idx of insideIndices) {
    const w = captionWords[idx];
    if (w.token.length >= 3) {
      const pos = sentenceTokens.indexOf(w.token);
      if (pos !== -1) {
        firstAnchorIdx = idx;
        firstAnchorPos = pos;
        break;
      }
    }
  }

  // Find last anchor inside
  let lastAnchorIdx = -1;
  let lastAnchorPos = -1;
  for (let k = insideIndices.length - 1; k >= 0; k--) {
    const idx = insideIndices[k];
    const w = captionWords[idx];
    if (w.token.length >= 3) {
      const pos = sentenceTokens.lastIndexOf(w.token);
      if (pos !== -1) {
        lastAnchorIdx = idx;
        lastAnchorPos = pos;
        break;
      }
    }
  }

  if (firstAnchorIdx === -1 || lastAnchorIdx === -1) return line;

  // Expand backwards
  let startIdx = firstAnchorIdx;
  let startPos = firstAnchorPos;
  while (startPos > 0 && startIdx > 0) {
    const prevIdx = startIdx - 1;
    const prevWord = captionWords[prevIdx];
    if (prevWord.token === sentenceTokens[startPos - 1]) {
      startIdx = prevIdx;
      startPos--;
    } else {
      break;
    }
  }

  // Expand forwards
  let endIdx = lastAnchorIdx;
  let endPos = lastAnchorPos;
  while (endPos < sentenceTokens.length - 1 && endIdx < captionWords.length - 1) {
    const nextIdx = endIdx + 1;
    const nextWord = captionWords[nextIdx];
    if (nextWord.token === sentenceTokens[endPos + 1]) {
      endIdx = nextIdx;
      endPos++;
    } else {
      break;
    }
  }

  const newStart = Math.min(line.start, captionWords[startIdx].start);
  const newEnd = Math.max(line.end, captionWords[endIdx].end);

  // If the span didn't widen, return original
  if (newStart === line.start && newEnd === line.end) {
    return line;
  }

  // Reconstruct text
  // We need to collect original texts from startIdx to endIdx.
  // However, multiple tokens might come from the same original word (e.g. "I'm" -> "i", "am").
  // We should collect unique original texts in order.
  // Ensure we don't lose words the line already had by clamping to insideIndices bounds.
  const safeStartIdx = Math.min(startIdx, insideIndices[0]);
  const safeEndIdx = Math.max(endIdx, insideIndices[insideIndices.length - 1]);

  const texts: string[] = [];
  let lastOriginal = "";
  for (let i = safeStartIdx; i <= safeEndIdx; i++) {
    const orig = captionWords[i].original;
    if (orig !== lastOriginal) {
      texts.push(orig);
      lastOriginal = orig;
    }
  }
  
  const newText = texts.join(" ");

  return { start: newStart, end: newEnd, text: newText };
}

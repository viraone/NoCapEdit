// Caption word times can run late. A section cut at the next word's time still holds that word's sound:
// what was heard in the section by itself says so, and the late word is moved back inside it.
export function keepHeardWords<T extends { start: number; end: number; text: string; words?: { start: number; end: number; text: string }[] }>(
  cues: T[],
  span: { start: number; end: number },
  heard: string | null | undefined
): T[] {
  if (!heard) return cues;

  const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "");
  const heardTokens = heard.split(/\s+/).map(norm).filter(t => t.length > 0);

  if (heardTokens.length === 0) return cues;

  const allWords: { word: { start: number; end: number; text: string }; cueIndex: number }[] = [];
  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    if (cue.words && cue.words.length > 0) {
      for (const w of cue.words) {
        allWords.push({ word: w, cueIndex: i });
      }
    }
  }

  if (allWords.length === 0) return cues;

  const insideIndices: number[] = [];
  for (let i = 0; i < allWords.length; i++) {
    const w = allWords[i].word;
    const mid = (w.start + w.end) / 2;
    if (mid >= span.start && mid <= span.end) {
      insideIndices.push(i);
    }
  }

  if (insideIndices.length === 0) return cues;

  const lastInsideIdx = insideIndices[insideIndices.length - 1];
  const lastWordEntry = allWords[lastInsideIdx];
  const lastWord = lastWordEntry.word;
  const ownerCueIndex = lastWordEntry.cueIndex;

  let matched = false;
  let nextWords: { word: { start: number; end: number; text: string }; cueIndex: number }[] = [];

  for (const k of [2, 1]) {
    const nextIndices = [];
    for (let i = lastInsideIdx + 1; i <= lastInsideIdx + k && i < allWords.length; i++) {
      nextIndices.push(i);
    }

    if (nextIndices.length !== k) continue;

    const nextEntries = nextIndices.map(i => allWords[i]);
    const firstNextWord = nextEntries[0].word;

    if (firstNextWord.start > span.end + 0.6) continue;

    const sequenceWords = [lastWord, ...nextEntries.map(e => e.word)];
    const sequenceNorms = sequenceWords.map(w => norm(w.text));

    if (sequenceNorms.length !== k + 1) continue;

    const heardSuffix = heardTokens.slice(-(k + 1));
    if (heardSuffix.length !== k + 1) continue;

    let matches = true;
    for (let i = 0; i < k + 1; i++) {
      if (sequenceNorms[i] !== heardSuffix[i]) {
        matches = false;
        break;
      }
    }

    if (matches) {
      matched = true;
      nextWords = nextEntries;
      break;
    }
  }

  if (!matched) return cues;

  const wordsToMove = [lastWord, ...nextWords.map(e => e.word)];
  const count = wordsToMove.length;
  const duration = span.end - lastWord.start;
  const slotDuration = duration / count;

  const newTimings = wordsToMove.map((_, i) => ({
    start: lastWord.start + i * slotDuration,
    end: lastWord.start + (i + 1) * slotDuration
  }));

  const result = [...cues];

  const ownerCue = cues[ownerCueIndex];

  const wordsMovingToOwner: { start: number; end: number; text: string }[] = [];
  const cuesToModify = new Set<number>();

  for (let i = 0; i < nextWords.length; i++) {
    const entry = nextWords[i];
    const newTiming = newTimings[i + 1]; // +1 because newTimings[0] is for lastWord
    const updatedWord = { ...entry.word, start: newTiming.start, end: newTiming.end };

    if (entry.cueIndex === ownerCueIndex) {
    } else {
      wordsMovingToOwner.push(updatedWord);
      cuesToModify.add(entry.cueIndex);
    }
  }

  const newOwnerWords: { start: number; end: number; text: string }[] = [];
  let lastWordFound = false;

  for (const w of ownerCue.words || []) {
    if (w === lastWord) {
      newOwnerWords.push({ ...w, start: newTimings[0].start, end: newTimings[0].end });
      lastWordFound = true;
    } else if (lastWordFound) {
      const nextEntry = nextWords.find(e => e.word === w && e.cueIndex === ownerCueIndex);
      if (nextEntry) {
        const idx = nextWords.indexOf(nextEntry);
        const newTiming = newTimings[idx + 1];
        newOwnerWords.push({ ...w, start: newTiming.start, end: newTiming.end });
      } else {
        newOwnerWords.push(w);
      }
    } else {
      newOwnerWords.push(w);
    }
  }

  newOwnerWords.push(...wordsMovingToOwner);

  let newOwnerText = ownerCue.text;
  if (wordsMovingToOwner.length > 0) {
    const appendedText = wordsMovingToOwner.map(w => w.text).join(" ");
    newOwnerText = newOwnerText + " " + appendedText;
  }

  const newOwnerCue = {
    ...ownerCue,
    words: newOwnerWords,
    text: newOwnerText
  };

  result[ownerCueIndex] = newOwnerCue;

  const movedWordsByCue = new Map<number, { start: number; end: number; text: string }[]>();
  for (const entry of nextWords) {
    if (entry.cueIndex !== ownerCueIndex) {
      if (!movedWordsByCue.has(entry.cueIndex)) {
        movedWordsByCue.set(entry.cueIndex, []);
      }
      movedWordsByCue.get(entry.cueIndex)!.push(entry.word);
    }
  }

  for (const [cueIndex, movedWords] of movedWordsByCue.entries()) {
    const cue = cues[cueIndex];
    const movedTexts = movedWords.map(w => w.text);

    const remainingWords = (cue.words || []).filter(w => !movedWords.includes(w));

    let newText = cue.text;
    for (const text of movedTexts) {
      if (newText.startsWith(text)) {
        newText = newText.substring(text.length).trim();
      } else {
        const textWords = newText.split(/\s+/);
        const movedCount = movedTexts.length;
        if (textWords.length >= movedCount) {
          newText = textWords.slice(movedCount).join(" ");
        }
      }
    }

    if (remainingWords.length === 0) {
      result[cueIndex] = undefined as unknown as T;
    } else {
      const newStart = remainingWords[0].start;
      result[cueIndex] = {
        ...cue,
        words: remainingWords,
        text: newText,
        start: newStart
      };
    }
  }

  return result.filter(c => c !== undefined);
}

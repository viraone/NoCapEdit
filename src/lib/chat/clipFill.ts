import { clipListFromAsk } from "@/lib/chat/clipList";

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function normalizeWords(words: string): string {
  return words
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function extractQuotedStrings(line: string): string[] {
  const results: string[] = [];
  const regex = /["“”]([^"“”]+)["“”]/g;
  let match;
  while ((match = regex.exec(line)) !== null) {
    results.push(match[1]);
  }
  return results;
}

export function fillFromClipList(entries: readonly unknown[], askText: string, videoLength?: number): unknown[] {
  const clips = clipListFromAsk(askText);
  if (clips.length === 0 || entries.length === 0) {
    return [...entries];
  }

  const hasKeepTime = entries.some(
    (e) => e && typeof e === "object" && (e as Record<string, unknown>).type === "keep_time",
  );
  const hasKeepParts = entries.some(
    (e) => e && typeof e === "object" && (e as Record<string, unknown>).type === "keep_parts",
  );

  const result: unknown[] = [...entries];

  if (!hasKeepTime && !hasKeepParts && !/\b(remove|delete|take out|cut out)\s+(these\s+|the\s+following\s+)?clips?\b/i.test(askText)) {
    const allRanges: { from: number; to: number }[] = [];
    for (const clip of clips) {
      for (const range of clip.ranges) {
        allRanges.push({ from: range.from, to: range.to });
      }
    }

    let maxTo = -Infinity;
    for (const r of allRanges) {
      if (r.to > maxTo) {
        maxTo = r.to;
      }
    }

    const skipByLength = videoLength !== undefined && maxTo > videoLength + 1;

    if (!skipByLength && allRanges.length > 0) {
      const keep = allRanges.map((r) => ({ from: formatTime(r.from), to: formatTime(r.to) }));
      result.unshift({ type: "keep_time", keep });
    }
  }

  const existingAddTexts = entries.filter(
    (e) => e && typeof e === "object" && (e as Record<string, unknown>).type === "add_text",
  ) as { words: string; where: string }[];

  const carriedWords = new Set(existingAddTexts.map((e) => normalizeWords(e.words)));

  const wordsToAdd: { words: string; where: string }[] = [];

  const addWord = (words: string, where: string) => {
    const normalized = normalizeWords(words);
    if (!carriedWords.has(normalized)) {
      carriedWords.add(normalized);
      wordsToAdd.push({ words, where });
    }
  };

  if (/\b(label|overlay)/i.test(askText)) {
    for (const clip of clips) {
      if (clip.label) {
        addWord(clip.label, "bottom");
      }
    }
  }

  const lines = askText.split("\n");
  for (const line of lines) {
    if (/\bduring\s+Clip\s+\d+/i.test(line) && /\btext\b/i.test(line)) {
      const quoted = extractQuotedStrings(line);
      const where = /\btop\b/i.test(line) ? "top" : "bottom";
      for (const word of quoted) {
        addWord(word, where);
      }
    }
  }

  for (const item of wordsToAdd) {
    result.push({
      type: "add_text",
      words: item.words,
      where: item.where,
    });
  }

  return result;
}

export function dropUnaskedCuts<T>(message: string, text: string, raw: T): { text: string; raw: T } {
  if (!isHearingProblem(message)) {
    return { text, raw };
  }
  if (asksToCut(message)) {
    return { text, raw };
  }
  if (!Array.isArray(raw)) {
    return { text, raw };
  }
  const cutTypes = new Set([
    "cut_time",
    "cut_part",
    "cut_words",
    "cut_start",
    "keep_time",
    "keep_parts",
    "trim_to_words",
    "trim_piece",
    "remove_piece",
  ]);
  const filtered = (raw as unknown[]).filter((item) => {
    const type = (item as { type?: unknown })?.type;
    return !cutTypes.has(type as string);
  });
  if (filtered.length === (raw as unknown[]).length) {
    return { text, raw };
  }
  const newText = tidyText(text);
  return { text: newText, raw: filtered as T };
}

function isHearingProblem(message: string): boolean {
  if (message.length > 300) {
    return false;
  }
  const normalized = normalize(message);
  const patterns = [
    /\bnot\s+hearing\b/,
    /\bcan(?:['’]t|\s+not)\s+hear\b/,
    /\bcannot\s+be\s+heard\b/,
    /\bmissing\b/,
    /\bcuts\s+off\b/,
    /\bcuts\s+out\b/,
    /\bwrong\s+with\s+the\s+sound\b/,
    /\bclipped\b/,
    /\b(is|are|was|were|gets|got|being|been)\s+cut\s+off\b/,
    /\b(is|are|was|were|gets|got|being|been)\s+cut\s+out\b/,
    /\bvoice\s+is\s+cut\b/,
    /\bvoice\s+is\s+clipped\b/,
    /\baudio\s+cuts\b/,
    /\baudio\s+is\s+missing\b/,
    /\baudio\s+is\s+cut\b/,
    /\bsound\s+is\s+missing\b/,
    /\bsound\s+is\s+cut\b/,
    /\bhear\s+half\b/,
    /\bonly\s+hear\b/,
  ];
  return patterns.some((p) => p.test(normalized));
}

function asksToCut(message: string): boolean {
  const normalized = normalize(message);
  const blanked = blankProblemDescriptions(normalized);
  const cutWords = [
    /\bcut\b/,
    /\bremove\b/,
    /\bdelete\b/,
    /\btrim\b/,
    /\bkeep\b/,
    /\bdrop\b/,
    /\bshorten\b/,
    /\bskip\b/,
    /\bsnip\b/,
    /\bget\s+rid\b/,
    /\btake\s+.*?\s+out\b/,
  ];
  return cutWords.some((p) => p.test(blanked));
}

function blankProblemDescriptions(text: string): string {
  let result = text;
  result = result.replace(/\bcuts\s+off\b/g, " ");
  result = result.replace(/\bcuts\s+out\b/g, " ");
  result = result.replace(/\bcutting\s+off\b/g, " ");
  result = result.replace(/\bcutting\s+out\b/g, " ");
  result = result.replace(/\b(is|are|was|were|gets|got|being|been)\s+cut\s+off\b/g, "$1 ");
  result = result.replace(/\b(is|are|was|were|gets|got|being|been)\s+cut\s+out\b/g, "$1 ");
  return result;
}

function normalize(message: string): string {
  return message.toLowerCase().replace(/['’]/g, "'");
}

function tidyText(text: string): string {
  const fallback = "I can't hear the video, so I can't check that sound. Nothing was changed.";
  let trimmed = text.trim();
  if (!trimmed) {
    return fallback;
  }
  const sentences = splitSentences(trimmed);
  if (sentences.length > 0) {
    const lastSentence = sentences[sentences.length - 1];
    if (lastSentence.trim().endsWith(":")) {
      sentences.pop();
      trimmed = sentences.join(" ").trim();
    }
  }
  if (!trimmed) {
    return fallback;
  }
  return trimmed;
}

function splitSentences(text: string): string[] {
  const sentences: string[] = [];
  let current = "";
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    current += char;
    if (char === ".") {
      const next = text[i + 1];
      if (next === undefined || next === " " || next === "\n" || next === "\t") {
        const prev = text[i - 1];
        if (prev !== undefined && /\d/.test(prev)) {
          const afterDot = text.slice(i + 1);
          const match = afterDot.match(/^\s*\d/);
          if (match) {
            continue;
          }
        }
        sentences.push(current);
        current = "";
      }
    } else if (char === "!" || char === "?") {
      sentences.push(current);
      current = "";
    }
  }
  if (current.trim()) {
    sentences.push(current);
  }
  return sentences;
}

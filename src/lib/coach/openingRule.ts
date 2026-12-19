export type RuleLine = { start: number; end: number; text: string; words?: { start: number; end: number; text: string }[] };
export type CloseLine = { start: number; end: number; words: string; breaks: string[] };

export function sentencesOf(lines: RuleLine[]): { start: number; end: number; words: string }[] {
  const sentences: { start: number; end: number; words: string }[] = [];
  let currentTokens: { start: number; end: number; text: string }[] = [];

  for (const line of lines) {
    const tokens = line.words && line.words.length > 0
      ? line.words
      : [{ start: line.start, end: line.end, text: line.text }];
    
    for (const token of tokens) {
      currentTokens.push(token);
      const trimmedToken = token.text.trim();
      if (/[.!?]$/.test(trimmedToken)) {
        const start = currentTokens[0].start;
        const end = currentTokens[currentTokens.length - 1].end;
        const words = currentTokens.map((t) => t.text.trim()).join(" ");
        sentences.push({ start, end, words });
        currentTokens = [];
      }
    }
  }

  if (currentTokens.length > 0) {
    const start = currentTokens[0].start;
    const end = currentTokens[currentTokens.length - 1].end;
    const words = currentTokens.map((t) => t.text.trim()).join(" ");
    sentences.push({ start, end, words });
  }
  return sentences;
}

export function openingRule(lines: RuleLine[], max = 3): { met: boolean; closest: CloseLine[] } {
  const sentences = sentencesOf(lines);

  const worksVerbRegex = /\b(works|worked|stops|stopped|removes|removed|eliminates|eliminated|eliminate|remove|stop|gets rid of|got rid of|takes care of|took care of|neutralizes|neutralized)\b/i;
  const hedgeRegex = /\b(intended|designed|meant|supposed|if|not|never|whether|might|may|hope|hopefully|wasn't|doesn't|didn't|isn't|won't|can't)\b/i;
  const hedgeRegex2 = /\b(wasn’t|doesn’t|didn’t|isn’t|won’t|can’t)\b/i;
  const productRegex = /\b(purifiers?|purified air|purrified air|air filter)\b/i;
  const smellRegex = /\b(odou?r|smell|stink)\w*/i;

  const candidates: CloseLine[] = [];
  let met = false;

  for (const s of sentences) {
    const trimmedWords = s.words.trim();
    if (trimmedWords.endsWith("?")) {
      continue;
    }
    const wordCount = trimmedWords.split(/\s+/).filter((w) => w.length > 0).length;
    if (wordCount < 3) {
      continue;
    }

    const breaks: string[] = [];
    const namesProduct = productRegex.test(trimmedWords);
    const saysWorks = worksVerbRegex.test(trimmedWords) && !hedgeRegex.test(trimmedWords) && !hedgeRegex2.test(trimmedWords);
    const hasSmell = smellRegex.test(trimmedWords);

    if (!namesProduct) {
      breaks.push("does not name the product");
    }
    if (!saysWorks) {
      breaks.push("does not say it works");
    }
    if (s.end - s.start > 10) {
      const n = Math.round(s.end - s.start);
      breaks.push(`longer than 10 s (${n} s)`);
    }

    if (breaks.length === 0) {
      met = true;
      break;
    }

    if (namesProduct || saysWorks || hasSmell) {
      candidates.push({
        start: s.start,
        end: s.end,
        words: trimmedWords,
        breaks,
      });
    }
  }

  if (met) {
    return { met: true, closest: [] };
  }

  candidates.sort((a, b) => {
    const aShort = a.end - a.start <= 10 ? 0 : 1;
    const bShort = b.end - b.start <= 10 ? 0 : 1;
    if (aShort !== bShort) {
      return aShort - bShort;
    }
    if (a.breaks.length !== b.breaks.length) {
      return a.breaks.length - b.breaks.length;
    }
    const aWorks = !a.breaks.includes("does not say it works") ? 0 : 1;
    const bWorks = !b.breaks.includes("does not say it works") ? 0 : 1;
    if (aWorks !== bWorks) {
      return aWorks - bWorks;
    }
    const aNames = !a.breaks.includes("does not name the product") ? 0 : 1;
    const bNames = !b.breaks.includes("does not name the product") ? 0 : 1;
    if (aNames !== bNames) {
      return aNames - bNames;
    }
    const aSmell = smellRegex.test(a.words) ? 0 : 1;
    const bSmell = smellRegex.test(b.words) ? 0 : 1;
    if (aSmell !== bSmell) {
      return aSmell - bSmell;
    }
    return a.start - b.start;
  });

  return {
    met: false,
    closest: candidates.slice(0, max),
  };
}

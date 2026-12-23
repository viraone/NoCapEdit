import type { SpokenWord } from "@/lib/chat/transcriptCuts";

export interface PartSentence {
  n: number;
  start: number;
  end: number;
  text: string;
}

export interface PartPick {
  part: number;
  first: number;
  last: number;
}

export interface PartLength {
  part: number;
  from: number;
  to: number;
  seconds: number;
}

function stripClosingQuotes(text: string): string {
  return text.replace(/["”'’]+$/, "");
}

function endsWithPunctuation(text: string): boolean {
  const stripped = stripClosingQuotes(text);
  return /[.?!]$/.test(stripped);
}

export function sentenceList(words: SpokenWord[]): PartSentence[] {
  if (words.length === 0) {
    return [];
  }

  const sentences: PartSentence[] = [];
  let currentWords: SpokenWord[] = [];

  const flush = () => {
    if (currentWords.length === 0) {
      return;
    }
    const first = currentWords[0];
    const last = currentWords[currentWords.length - 1];
    const text = currentWords.map((w) => w.text).join(" ");
    sentences.push({
      n: sentences.length + 1,
      start: first.start,
      end: last.end,
      text,
    });
    currentWords = [];
  };

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    currentWords.push(word);

    const isLast = i === words.length - 1;
    const nextWord = isLast ? null : words[i + 1];

    let shouldEnd = false;

    if (endsWithPunctuation(word.text)) {
      shouldEnd = true;
    } else if (nextWord && nextWord.start - word.end >= 1.5) {
      shouldEnd = true;
    }

    if (shouldEnd) {
      flush();
    }
  }

  flush();

  return sentences;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function spansForPicks(
  sentences: PartSentence[],
  picks: PartPick[],
  total: number
): { spans: { from: number; to: number }[]; lengths: PartLength[] } {
  const lengths: PartLength[] = [];
  const rawSpans: { from: number; to: number }[] = [];

  for (const pick of picks) {
    const { first, last } = pick;
    if (
      !Number.isInteger(first) ||
      !Number.isInteger(last) ||
      first < 1 ||
      last < first ||
      last > sentences.length
    ) {
      continue;
    }

    const firstSentence = sentences[first - 1];
    const lastSentence = sentences[last - 1];

    let from = firstSentence.start;
    if (first === 1) {
      from = Math.max(0, firstSentence.start - 0.15);
    } else {
      const prevSentence = sentences[first - 2];
      const gap = firstSentence.start - prevSentence.end;
      const leadIn = Math.min(0.15, gap / 2);
      from = Math.max(0, firstSentence.start - leadIn);
    }

    let to = lastSentence.end;
    if (last === sentences.length) {
      to = Math.min(total, lastSentence.end + 0.25);
    } else {
      const nextSentence = sentences[last];
      const gap = nextSentence.start - lastSentence.end;
      const tail = Math.min(0.25, gap / 2);
      to = lastSentence.end + tail;
    }

    from = round2(from);
    to = round2(to);

    lengths.push({
      part: pick.part,
      from,
      to,
      seconds: round2(to - from),
    });

    rawSpans.push({ from, to });
  }

  rawSpans.sort((a, b) => a.from - b.from);

  const spans: { from: number; to: number }[] = [];
  for (const span of rawSpans) {
    if (spans.length === 0) {
      spans.push({ ...span });
      continue;
    }
    const lastSpan = spans[spans.length - 1];
    if (span.from - lastSpan.to <= 0.3) {
      lastSpan.to = Math.max(lastSpan.to, span.to);
    } else {
      spans.push({ ...span });
    }
  }

  return { spans, lengths };
}

function cleanStringList(value: unknown, maxCount: number): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      continue;
    }
    const trimmed = item.trim();
    if (trimmed.length === 0) {
      continue;
    }
    const cut = trimmed.slice(0, 200);
    result.push(cut);
    if (result.length >= maxCount) {
      break;
    }
  }
  return result;
}

export function planKeepParts(
  entry: Record<string, unknown>
):
  | {
      change: {
        type: "keep_parts";
        summary: string;
        parts: string[];
        leaveOut: string[];
        target?: number;
      };
    }
  | { refused: string } {
  const parts = cleanStringList(entry.parts, 12);
  if (parts.length === 0) {
    return { refused: "Say which parts to keep." };
  }

  const leaveOut = cleanStringList(entry.leave_out, 8);

  let target: number | undefined;
  if (typeof entry.asked_length === "number" && Number.isFinite(entry.asked_length)) {
    if (entry.asked_length >= 5 && entry.asked_length <= 600) {
      target = entry.asked_length;
    }
  }

  let summary = "Keep only the parts you named, found in what is said: " + parts.join("; ");
  if (summary.length > 240) {
    summary = summary.slice(0, 239) + "…";
  }

  const change: {
    type: "keep_parts";
    summary: string;
    parts: string[];
    leaveOut: string[];
    target?: number;
  } = {
    type: "keep_parts",
    summary,
    parts,
    leaveOut,
  };

  if (target !== undefined) {
    change.target = target;
  }

  return { change };
}

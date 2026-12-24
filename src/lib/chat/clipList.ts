export interface ListedClip {
  n: number;
  ranges: { from: number; to: number }[];
  label: string | null;
}

function parseTime(t: string): number | null {
  const parts = t.split(":");
  if (parts.length === 2) {
    const m = parseInt(parts[0], 10);
    const s = parseFloat(parts[1]);
    if (isNaN(m) || isNaN(s)) {
      return null;
    }
    return m * 60 + s;
  }
  if (parts.length === 3) {
    const h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    const s = parseFloat(parts[2]);
    if (isNaN(h) || isNaN(m) || isNaN(s)) {
      return null;
    }
    return h * 3600 + m * 60 + s;
  }
  return null;
}

const TIME_RE = String.raw`\d{1,2}:\d{2}(?:\.\d+)?|\d{1,2}:\d{2}:\d{2}(?:\.\d+)?`;
const RANGE_RE = new RegExp(
  `(${TIME_RE})\\s*(?:–|—|-|to)\\s*(${TIME_RE})`,
  "g"
);

function extractRanges(bracketContent: string): { from: number; to: number }[] {
  const ranges: { from: number; to: number }[] = [];
  let match: RegExpExecArray | null;
  RANGE_RE.lastIndex = 0;
  while ((match = RANGE_RE.exec(bracketContent)) !== null) {
    const from = parseTime(match[1]);
    const to = parseTime(match[2]);
    if (from === null || to === null) {
      continue;
    }
    if (to > from) {
      ranges.push({ from, to });
    }
  }
  return ranges;
}

const CLIP_LINE_RE = /^\s*[-–•*]?\s*Clip\s+(\d+)\s*\(([^)]*)\)/i;
const LABEL_LINE_RE = /^\s*[-–•*]?\s*Clip\s+(\d+)\s*:\s*["“](.+?)["”]/i;

export function clipListFromAsk(message: string): ListedClip[] {
  const lines = message.split("\n");
  const clips = new Map<number, ListedClip>();

  for (const line of lines) {
    const clipMatch = line.match(CLIP_LINE_RE);
    if (clipMatch) {
      const n = parseInt(clipMatch[1], 10);
      const ranges = extractRanges(clipMatch[2]);
      if (ranges.length > 0) {
        const existing = clips.get(n);
        if (existing) {
          existing.ranges.push(...ranges);
        } else {
          clips.set(n, { n, ranges, label: null });
        }
      }
      continue;
    }
    const labelMatch = line.match(LABEL_LINE_RE);
    if (labelMatch) {
      const n = parseInt(labelMatch[1], 10);
      const label = labelMatch[2].trim();
      const existing = clips.get(n);
      if (existing) {
        existing.label = label;
      } else {
        clips.set(n, { n, ranges: [], label });
      }
    }
  }

  const withRanges = [...clips.values()].filter((c) => c.ranges.length > 0);
  if (withRanges.length < 2) {
    return [];
  }
  withRanges.sort((a, b) => a.n - b.n);
  return withRanges;
}

function normalizeForCompare(s: string): string {
  let out = s.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "");
  out = out.replace(/\s+/g, " ").trim().toLowerCase();
  out = out.replace(/[.,;:!?]+$/, "");
  return out;
}

const QUOTED_RE = /["“]([^"”]+)["”]/g;

export function exactProducerWords(words: string, message: string): string {
  const target = normalizeForCompare(words);
  let match: RegExpExecArray | null;
  QUOTED_RE.lastIndex = 0;
  while ((match = QUOTED_RE.exec(message)) !== null) {
    const quoted = match[1];
    if (normalizeForCompare(quoted) === target) {
      return quoted.trim();
    }
  }
  return words;
}

import { widenLine, CaptionCue } from "@/lib/coach/widenLine";

const STOP_WORDS = new Set([
  'the', 'and', 'you', 'your', 'for', 'with', 'that', 'this', 'just', 'what',
  'can', 'got', 'now', 'are', 'was', 'his', 'her', 'its', 'our', 'get', 'how',
  'why', 'from', 'have',
]);

function removeQuotedParts(text: string): string {
  // A quote starts with ' after a space or line start and ends with ' followed
  // by space, punctuation or line end. "video's" is not a quote.
  return text.replace(/(^|\s)'[^']*'(?=\s|[.,;:!?)]|$)/g, '$1');
}

export function isStartTrimFix(text: string): boolean {
  const lower = removeQuotedParts(text.toLowerCase());
  return (
    /\b(trim|cut|remove|shave|skip)\b.*\b(start|beginning|intro)\b/.test(lower) ||
    /\bstart (the|your) (video|reel|clip) (at|on|with|from)\b/.test(lower) ||
    /\bcut the first \d/.test(lower) ||
    /\b(removing|cutting|trimming) everything before\b/.test(lower)
  );
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/'/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function significantWords(text: string): Set<string> {
  const words = new Set<string>();
  for (const w of tokenize(text)) {
    if (w.length >= 3 && !STOP_WORDS.has(w)) words.add(w);
  }
  return words;
}

export function promiseLine(
  cues: CaptionCue[],
  promise: string
): { start: number; end: number; text: string } | null {
  const promiseWords = significantWords(promise);
  if (promiseWords.size === 0) return null;

  const sorted = [...cues].sort((a, b) => a.start - b.start);
  const cueWords = sorted.map((c) => significantWords(c.text));

  let best: { score: number; count: number; start: number; end: number; text: string } | null = null;

  for (let i = 0; i < sorted.length; i++) {
    const window = new Set<string>();
    for (let size = 1; size <= 3 && i + size - 1 < sorted.length; size++) {
      const j = i + size - 1;
      for (const w of cueWords[j]) window.add(w);

      let score = 0;
      for (const w of window) {
        if (promiseWords.has(w)) score++;
      }

      const qualifies = score >= Math.min(2, promiseWords.size) && score >= promiseWords.size / 2;
      if (!qualifies) continue;

      const candidate = {
        score,
        count: size,
        start: sorted[i].start,
        end: sorted[j].end,
        text: sorted.slice(i, j + 1).map((c) => c.text).join(' '),
      };

      if (
        !best ||
        candidate.score > best.score ||
        (candidate.score === best.score && candidate.count < best.count) ||
        (candidate.score === best.score && candidate.count === best.count && candidate.start < best.start)
      ) {
        best = candidate;
      }
    }
  }

  if (!best) return null;
  return widenLine(sorted, { start: best.start, end: best.end, text: best.text }, promise);
}

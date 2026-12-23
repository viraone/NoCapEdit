import type { VideoProject } from "@/lib/models/project";
import type { PlannedChange } from "@/lib/chat/changeTypes";
import { layoutClips } from "@/lib/models/timeline";
import { findPhraseRanges, wordList, type Range, type SpokenWord } from "@/lib/chat/transcriptCuts";

const CONTRACTION_PAIRS: Array<[string, string]> = [
  ["does not", "doesn't"],
  ["do not", "don't"],
  ["did not", "didn't"],
  ["is not", "isn't"],
  ["are not", "aren't"],
  ["was not", "wasn't"],
  ["were not", "weren't"],
  ["has not", "hasn't"],
  ["have not", "haven't"],
  ["had not", "hadn't"],
  ["will not", "won't"],
  ["would not", "wouldn't"],
  ["could not", "couldn't"],
  ["should not", "shouldn't"],
  ["cannot", "can't"],
  ["can not", "can't"],
  ["it is", "it's"],
  ["that is", "that's"],
  ["there is", "there's"],
  ["I am", "I'm"],
  ["I have", "I've"],
  ["I will", "I'll"],
  ["I would", "I'd"],
  ["you are", "you're"],
  ["we are", "we're"],
  ["they are", "they're"],
];

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function apostrophePattern(s: string): string {
  return escapeRegExp(s).replace(/'/g, "['\u2019]");
}

function replaceWholeWords(
  phrase: string,
  from: string,
  to: string
): string {
  const pattern = new RegExp(`(^|[^a-z0-9])(${apostrophePattern(from)})(?=$|[^a-z0-9])`, "gi");
  return phrase.replace(pattern, (_m, pre: string) => pre + to);
}

export function contractionVariants(phrase: string): string[] {
  const results: string[] = [];
  const seen = new Set<string>();

  function add(candidate: string): void {
    const key = candidate.toLowerCase();
    if (key === phrase.toLowerCase()) return;
    if (seen.has(key)) return;
    seen.add(key);
    results.push(candidate);
  }

  let longToShort = phrase;
  for (const [long, short] of CONTRACTION_PAIRS) {
    longToShort = replaceWholeWords(longToShort, long, short);
  }
  add(longToShort);

  let shortToLong = phrase;
  for (const [long, short] of CONTRACTION_PAIRS) {
    const replacement = long === "cannot" ? "cannot" : long;
    shortToLong = replaceWholeWords(shortToLong, short, replacement);
  }
  add(shortToLong);

  return results;
}

export function findPhraseMatch(
  project: VideoProject,
  phrase: string,
  atSec: number | null,
  preferAfterFrom?: number,
  refused?: string[]
): { range: Range; usedPhrase: string } | null {
  const variants = [phrase, ...contractionVariants(phrase)];
  let matches: Range[] = [];
  let usedPhrase = phrase;
  for (const variant of variants) {
    matches = findPhraseRanges(project, variant);
    if (matches.length > 0) {
      usedPhrase = variant;
      break;
    }
  }
  if (matches.length === 0) {
    if (refused) {
      refused.push(`I could not find "${phrase}" in the captions.`);
    }
    return null;
  }
  let chosen: Range | null = matches.length === 1 ? matches[0] : null;
  if (!chosen && preferAfterFrom !== undefined) {
    chosen = matches.find((m) => m.from >= preferAfterFrom) ?? null;
  }
  if (!chosen && atSec !== null) {
    let best = matches[0];
    let bestDist = Math.abs(best.from - atSec);
    for (let i = 1; i < matches.length; i++) {
      const dist = Math.abs(matches[i].from - atSec);
      if (dist < bestDist) {
        best = matches[i];
        bestDist = dist;
      }
    }
    chosen = best;
  }
  if (!chosen) {
    if (refused) {
      refused.push(`"${usedPhrase}" is said ${matches.length} times. Say where, for example at 0:34.`);
    }
    return null;
  }
  return { range: chosen, usedPhrase };
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function trimmedField(entry: Record<string, unknown>, key: string): string | undefined {
  const raw = entry[key];
  if (typeof raw !== "string") return undefined;
  const t = raw.trim();
  if (t.length < 1 || t.length > 200) return undefined;
  return t;
}

export function planTrimToWords(
  entry: Record<string, unknown>,
  ctx: {
    project: VideoProject;
    must: { start: number; end: number } | null;
    toSec: (v: unknown) => number | null;
    clock: (s: number) => string;
  }
): { changes: PlannedChange[]; refused: string[] } {
  const refused: string[] = [];
  const project = ctx.project;

  if (!project.cues || project.cues.length === 0) {
    return { changes: [], refused: ["There are no captions to search yet."] };
  }

  const startOn = trimmedField(entry, "start_on");
  const endAfter = trimmedField(entry, "end_after");

  if (startOn === undefined && endAfter === undefined) {
    return { changes: [], refused: ["Say the words the clip should start on or end after."] };
  }

  const atSec = ctx.toSec(entry.at);

  function findMatch(
    phrase: string,
    preferAfterFrom?: number
  ): { range: Range; usedPhrase: string } | null {
    return findPhraseMatch(project, phrase, atSec, preferAfterFrom, refused);
  }

  const layouts = layoutClips(project.clips);
  const words = wordList(project);

  let startOnMatch: { range: Range; usedPhrase: string } | null = null;
  if (startOn !== undefined) {
    startOnMatch = findMatch(startOn);
  }

  let endAfterMatch: { range: Range; usedPhrase: string } | null = null;
  if (endAfter !== undefined) {
    const prefer = startOnMatch ? startOnMatch.range.from : undefined;
    endAfterMatch = findMatch(endAfter, prefer);
  }

  const ranges: Range[] = [];
  const summaryParts: string[] = [];

  if (startOn !== undefined && startOnMatch) {
    const m = startOnMatch.range;
    const used = startOnMatch.usedPhrase;
    const p = m.from + 0.03;
    const layout = layouts.find((l) => l.start <= p && p < l.end);
    if (!layout) {
      refused.push(`I could not find "${startOn}" in the captions.`);
    } else {
      const n = layout.index + 1;
      let firstQuoted: SpokenWord | null = null;
      for (const w of words) {
        if (w.start >= m.from - 0.05 && w.end <= m.to + 0.05) {
          if (!firstQuoted || w.start < firstQuoted.start) {
            firstQuoted = w;
          }
        }
      }
      let prev: SpokenWord | null = null;
      if (firstQuoted) {
        for (const w of words) {
          if (w.end <= firstQuoted.start && w.start >= layout.start) {
            if (!prev || w.end > prev.end) {
              prev = w;
            }
          }
        }
      }
      const firstStart = firstQuoted ? firstQuoted.start : m.from;
      const lead = prev ? Math.min(0.08, Math.max(0, firstStart - prev.end) / 2) : 0.08;
      let cutTo = Math.max(layout.start, firstStart - lead);
      if (prev && prev.end <= firstStart) {
        cutTo = Math.max(cutTo, prev.end);
      }
      cutTo = Math.min(cutTo, firstStart);
      const range: Range = { from: round2(layout.start), to: round2(cutTo) };
      if (cutTo - layout.start < 0.2) {
        refused.push(`The clip already starts on "${used}".`);
      } else {
        ranges.push(range);
        const len = range.to - range.from;
        summaryParts.push(`Clip ${n} starts on "${used}" (cuts ${len.toFixed(1)} s before it)`);
      }
    }
  }

  if (endAfter !== undefined && endAfterMatch) {
    const m = endAfterMatch.range;
    const used = endAfterMatch.usedPhrase;
    const q = m.to - 0.03;
    const layout = layouts.find((l) => l.start <= q && q < l.end);
    if (!layout) {
      refused.push(`I could not find "${endAfter}" in the captions.`);
    } else {
      const n = layout.index + 1;
      let lastQuoted: SpokenWord | null = null;
      for (const w of words) {
        if (w.start >= m.from - 0.05 && w.end <= m.to + 0.05) {
          if (!lastQuoted || w.end > lastQuoted.end) {
            lastQuoted = w;
          }
        }
      }
      let next: SpokenWord | null = null;
      if (lastQuoted) {
        for (const w of words) {
          if (w.start >= lastQuoted.end && w.end <= layout.end) {
            if (!next || w.start < next.start) {
              next = w;
            }
          }
        }
      }
      const lastEnd = lastQuoted ? lastQuoted.end : m.to;
      const tail = next ? Math.min(0.15, Math.max(0, next.start - lastEnd) / 2) : 0.15;
      let cutFrom = Math.min(layout.end, lastEnd + tail);
      if (next && next.start >= lastEnd) {
        cutFrom = Math.min(cutFrom, next.start);
      }
      cutFrom = Math.max(cutFrom, lastEnd);
      const range: Range = { from: round2(cutFrom), to: round2(layout.end) };
      if (layout.end - cutFrom < 0.2) {
        refused.push(`The clip already ends after "${used}".`);
      } else {
        ranges.push(range);
        const len = range.to - range.from;
        summaryParts.push(`Clip ${n} ends after "${used}" (cuts ${len.toFixed(1)} s after it)`);
      }
    }
  }

  const must = ctx.must;
  const keptRanges: Range[] = [];
  const keptSummaryParts: string[] = [];
  for (let i = 0; i < ranges.length; i++) {
    const r = ranges[i];
    if (must && Math.min(r.to, must.end) - Math.max(r.from, must.start) > 0.05) {
      refused.push(
        `That would cut the line your video is about (said from ${ctx.clock(must.start)} to ${ctx.clock(must.end)}). Change the promise card first if you want that.`
      );
    } else {
      keptRanges.push(r);
      keptSummaryParts.push(summaryParts[i]);
    }
  }

  if (keptRanges.length === 0) {
    return { changes: [], refused };
  }

  keptRanges.sort((a, b) => a.from - b.from);
  let summary = keptSummaryParts.join("; ");
  if (project.music) {
    summary += "; music does not move with the cut";
  }

  const change: PlannedChange = { type: "cut_words", summary, ranges: keptRanges };
  return { changes: [change], refused };
}


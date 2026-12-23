import type { VideoProject } from "@/lib/models/project";
import { findPhraseMatch } from "@/lib/chat/trimToWords";
import { wordList } from "@/lib/chat/transcriptCuts";

export function removedWordsBetween(
  project: VideoProject,
  after: string | null,
  before: string | null
): { startOn?: string; at?: number; endAfter?: string } | { refused: string } {
  const words = wordList(project);

  let startOn: string | undefined;
  let at: number | undefined;
  let afterTime: number | undefined;
  let F = -1;

  if (after !== null) {
    const afterWords = after.split(/\s+/).filter((w) => w.length > 0);
    const phrase = afterWords.slice(-5).join(" ");
    const m = findPhraseMatch(project, phrase, null);
    if (!m) {
      return { refused: `I could not find "${after}" in the captions.` };
    }
    for (let i = 0; i < words.length; i++) {
      if (words[i].start >= m.range.to - 0.05) {
        F = i;
        break;
      }
    }
    if (F === -1) {
      return { refused: "Nothing is said after that line." };
    }
    const startWords = words.slice(F, F + 3).map((w) => w.text);
    startOn = startWords.join(" ");
    at = words[F].start;
    afterTime = m.range.to;
  }

  let endAfter: string | undefined;
  let L = -1;

  if (before !== null) {
    const beforeWords = before.split(/\s+/).filter((w) => w.length > 0);
    const phrase = beforeWords.slice(0, 5).join(" ");
    const m2 = findPhraseMatch(project, phrase, null, afterTime);
    if (!m2) {
      return { refused: `I could not find "${before}" in the captions.` };
    }
    for (let i = words.length - 1; i >= 0; i--) {
      if (words[i].end <= m2.range.from + 0.05) {
        L = i;
        break;
      }
    }
    if (L === -1) {
      return { refused: "Nothing is said before that line." };
    }
    const endWords = words.slice(Math.max(0, L - 2), L + 1).map((w) => w.text);
    endAfter = endWords.join(" ");
  }

  if (after !== null && before !== null) {
    if (L < F) {
      return { refused: "Those two lines are already next to each other." };
    }
    const startCount = Math.min(3, L - F + 1);
    const startWords = words.slice(F, F + startCount).map((w) => w.text);
    startOn = startWords.join(" ");
    const endStart = Math.max(F, L - 2);
    const endWords = words.slice(endStart, L + 1).map((w) => w.text);
    endAfter = endWords.join(" ");
  }

  const result: { startOn?: string; at?: number; endAfter?: string } = {};
  if (startOn !== undefined) {
    result.startOn = startOn;
  }
  if (at !== undefined) {
    result.at = at;
  }
  if (endAfter !== undefined) {
    result.endAfter = endAfter;
  }
  return result;
}

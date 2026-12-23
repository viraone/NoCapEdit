import type { VideoProject } from "@/lib/models/project";
import type { PlanStep } from "@/lib/chat/wholeEdit";

interface Cue {
  id: string;
  start: number;
  end: number;
}

interface Range {
  from: number;
  to: number;
}

interface FinishSentenceChange {
  type: "finish_sentence";
  summary: string;
  targets: unknown[];
  spell?: { from: string; to: string }[];
}

interface FixCaptionChange {
  type: "fix_caption";
  summary: string;
  cueId: string;
  from: string;
  to: string;
}

interface DeleteCaptionChange {
  type: "delete_caption";
  summary: string;
  cueIds: string[];
}

interface RangedChange {
  ranges?: Range[];
}

function isFinishSentence(change: unknown): change is FinishSentenceChange {
  return (change as { type?: string }).type === "finish_sentence";
}

function isFixCaption(change: unknown): change is FixCaptionChange {
  return (change as { type?: string }).type === "fix_caption";
}

function isDeleteCaption(change: unknown): change is DeleteCaptionChange {
  return (change as { type?: string }).type === "delete_caption";
}

function rangesOf(change: unknown): Range[] | undefined {
  return (change as RangedChange).ranges;
}

function collectCutRanges(steps: PlanStep[]): Range[] {
  const ranges: Range[] = [];
  for (const step of steps) {
    if (step.kind !== "change") {
      continue;
    }
    const r = rangesOf(step.change);
    if (r) {
      ranges.push(...r);
    }
  }
  return ranges;
}

function cueOverlapsRange(cue: Cue, range: Range): boolean {
  return cue.start < range.to && range.from < cue.end;
}

function shouldDropDeleteCaption(
  change: DeleteCaptionChange,
  cues: Cue[],
  cutRanges: Range[],
): boolean {
  for (const cueId of change.cueIds) {
    const cue = cues.find((c) => c.id === cueId);
    if (!cue) {
      continue;
    }
    for (const range of cutRanges) {
      if (cueOverlapsRange(cue, range)) {
        return true;
      }
    }
  }
  return false;
}

function purify(word: string): string {
  return word.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
}

function stripPunctuationKeepCase(word: string): string {
  return word.replace(/[^a-zA-Z0-9]/g, "");
}

function extractSpellings(steps: PlanStep[]): { from: string; to: string }[] {
  const seen = new Set<string>();
  const spellings: { from: string; to: string }[] = [];
  for (const step of steps) {
    if (step.kind !== "change") {
      continue;
    }
    if (!isFixCaption(step.change)) {
      continue;
    }
    const fromWords = step.change.from.split(" ");
    const toWords = step.change.to.split(" ");
    if (fromWords.length !== toWords.length) {
      continue;
    }
    for (let i = 0; i < fromWords.length; i++) {
      const fw = fromWords[i];
      const tw = toWords[i];
      // Only a name (the new spelling starts with a capital) is safe to reuse for other words: "there" to "their" is not.
      if (purify(fw) !== purify(tw) && /^[A-Z]/.test(stripPunctuationKeepCase(tw))) {
        const from = purify(fw);
        const to = stripPunctuationKeepCase(tw);
        const key = `${from}Ā${to}`;
        if (!seen.has(key)) {
          seen.add(key);
          spellings.push({ from, to });
        }
      }
    }
  }
  return spellings;
}

const TAIL_TYPES = new Set(["export_video", "post_story", "post_reel", "save_version"]);

function tailTypeOf(change: unknown): string | undefined {
  const t = (change as { type?: string }).type;
  return t;
}

export function settleMends(project: VideoProject, steps: PlanStep[]): PlanStep[] {
  const hasFinish = steps.some(
    (s) => s.kind === "change" && isFinishSentence(s.change),
  );
  if (!hasFinish) {
    return steps;
  }

  const cutRanges = collectCutRanges(steps);
  const spellings = extractSpellings(steps);
  const cues = project.cues as unknown as Cue[];

  const others: PlanStep[] = [];
  const finishSteps: PlanStep[] = [];
  const tailSteps: PlanStep[] = [];

  for (const step of steps) {
    if (step.kind === "change" && isDeleteCaption(step.change)) {
      if (shouldDropDeleteCaption(step.change, cues, cutRanges)) {
        continue;
      }
    }

    if (step.kind === "change" && isFinishSentence(step.change)) {
      const newChange: FinishSentenceChange = { ...step.change };
      if (spellings.length > 0) {
        newChange.spell = spellings;
      } else {
        delete newChange.spell;
      }
      finishSteps.push({
        ...step,
        change: newChange as unknown as PlanStep extends { kind: "change"; change: infer C } ? C : never,
      });
      continue;
    }

    if (step.kind === "change") {
      const t = tailTypeOf(step.change);
      if (t && TAIL_TYPES.has(t)) {
        tailSteps.push(step);
        continue;
      }
    }

    others.push(step);
  }

  return [...others, ...finishSteps, ...tailSteps];
}

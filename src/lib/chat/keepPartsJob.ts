import { useEditor } from "@/store/editorStore";
import { layoutClips } from "@/lib/models/timeline";
import { wordList } from "@/lib/chat/transcriptCuts";
import { askParts } from "@/lib/chat/chatBridge";
import { sentenceList, spansForPicks } from "@/lib/chat/keepParts";
import { planChanges } from "@/lib/chat/planChanges";
import { applyChanges } from "@/lib/chat/applyChanges";
import type { PartLength } from "@/lib/chat/keepParts";

function clockText(t: number): string {
  const whole = Math.round(t);
  const m = Math.floor(whole / 60);
  return `${m}:${String(whole % 60).padStart(2, "0")}`;
}

export async function keepPartsNow(opts: {
  parts: string[];
  leaveOut: string[];
  target?: number;
  signal: AbortSignal;
  onProgress: (text: string) => void;
}): Promise<{ ok: true; note: string } | { ok: false; reason: string }> {
  try {
    const s = useEditor.getState();
    const project = s.project;
    if (!project) {
      return { ok: false, reason: "Open a project first." };
    }

    const words = wordList(project);
    if (words.length === 0) {
      return { ok: false, reason: "There are no captions to search yet." };
    }

    const sentences = sentenceList(words);
    if (sentences.length > 400) {
      return { ok: false, reason: "This video has too many sentences to search in one go." };
    }

    opts.onProgress("Finding the parts you named in what is said…");

    const askBase: {
      sentences: typeof sentences;
      parts: string[];
      leaveOut: string[];
      target?: number;
    } = {
      sentences,
      parts: opts.parts,
      leaveOut: opts.leaveOut,
    };
    if (opts.target !== undefined) {
      askBase.target = opts.target;
    }

    const first = await askParts(askBase);

    if (opts.signal.aborted) {
      return { ok: false, reason: "Stopped." };
    }
    if (!first) {
      return { ok: false, reason: "The parts could not be found just now. Nothing was changed." };
    }

    if (first.none.length > 0) {
      const missing = first.none.slice(0, 3).map((n) => opts.parts[n - 1]);
      const names = missing.map((n) => `"${n}"`).join(", ");
      return {
        ok: false,
        reason: `I could not find this in what is said: ${names}. Nothing was changed.`,
      };
    }

    // Every named part needs an answer: a part the reply skipped is never dropped silently.
    const answered = new Set(first.picks.map((pick) => pick.part));
    const skippedParts = opts.parts.filter((_, i) => !answered.has(i + 1));
    if (skippedParts.length > 0) {
      const names = skippedParts.slice(0, 3).map((n) => `"${n}"`).join(", ");
      return {
        ok: false,
        reason: `I could not find this in what is said: ${names}. Nothing was changed.`,
      };
    }

    const total = layoutClips(project.clips).reduce((m, l) => Math.max(m, l.end), 0);
    const firstFound = spansForPicks(sentences, first.picks, total);
    const firstKept = firstFound.spans.reduce((sum, s) => sum + (s.to - s.from), 0);

    let chosenFound = firstFound;
    let chosenKept = firstKept;

    if (opts.target !== undefined && firstKept > opts.target * 1.08) {
      opts.onProgress(`Narrowing the parts to about ${Math.round(opts.target)} seconds…`);
      const second = await askParts({
        ...askBase,
        again: { picks: first.picks, total: firstKept },
      });

      if (opts.signal.aborted) {
        return { ok: false, reason: "Stopped." };
      }

      if (second && second.none.length === 0 && second.picks.length === first.picks.length) {
        const secondFound = spansForPicks(sentences, second.picks, total);
        const secondKept = secondFound.spans.reduce((sum, s) => sum + (s.to - s.from), 0);
        if (secondKept < firstKept && secondKept >= 1) {
          chosenFound = secondFound;
          chosenKept = secondKept;
        }
      }
    }

    const now = useEditor.getState().project;
    if (!now || now.id !== project.id) {
      return {
        ok: false,
        reason: "The video was closed before the parts were found. Nothing was changed.",
      };
    }

    const raw = {
      type: "keep_time" as const,
      keep: chosenFound.spans.map((s) => ({ from: s.from, to: s.to })),
    };

    const plan = planChanges(now, [raw]);
    if (plan.changes.length === 0) {
      const reason = plan.refused[0] || "That would not cut anything.";
      return { ok: false, reason };
    }

    const change = plan.changes[0];
    let skipped = 0;
    useEditor.getState().update((draft) => {
      skipped = applyChanges(draft, [change]);
    });

    if (skipped > 0) {
      return { ok: false, reason: "That cut could not be made there." };
    }

    const note = buildNote(chosenFound.lengths, chosenKept, opts.parts, opts.target);
    return { ok: true, note };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : String(e) };
  }
}

function buildNote(
  lengths: PartLength[],
  kept: number,
  parts: string[],
  target?: number
): string {
  const pieces = lengths.map((l) => {
    const name = (parts[l.part - 1] ?? `Part ${l.part}`).slice(0, 40);
    const seconds = l.seconds.toFixed(1);
    return `${name} (${seconds} s)`;
  });
  const clock = clockText(kept);
  let note = "Kept " + pieces.join(", ") + `. ${clock} in all`;
  if (target !== undefined && kept > target * 1.08) {
    note += `, which is over the ${Math.round(target)} s you asked for. Say which part to shorten.`;
  } else {
    note += ".";
  }
  return note;
}

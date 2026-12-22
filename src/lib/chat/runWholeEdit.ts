import { useEditor } from "@/store/editorStore";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { layoutClips } from "@/lib/models/timeline";
import { planChanges, videoPrint } from "@/lib/chat/planChanges";
import { applyChanges } from "@/lib/chat/applyChanges";
import { actionsOf, type ActionChange } from "@/lib/chat/more";
import { runJob } from "@/lib/chat/jobs";
import { makeCaptionsNow } from "@/lib/coach/makeCaptions";
import { hookIndex, splitHook } from "@/lib/coach/hookView";
import { partsOf } from "@/lib/coach/spanParts";
import { keepPieces } from "@/lib/coach/keepPieces";
import { keepHookFirst } from "@/lib/coach/keepHookFirst";
import { currentBanner } from "@/lib/coach/banner";
import { usePromise } from "@/lib/coach/promiseStore";
import { openingKey, openingChosen } from "@/lib/coach/promise";
import type { PlanStep } from "@/lib/chat/wholeEdit";
import type { PlannedChange } from "@/lib/chat/changeTypes";
import type { LaughSpan, Span } from "@/lib/chat/reelRanges";
import { shiftForEarlierCuts } from "@/lib/chat/oneClock";
import type { BestPart } from "@/lib/chat/chatBridge";
import { runActionStep, formatDoneMessage, isNothingToDo, type StepResult } from "@/lib/chat/runPlanAction";

export type { StepResult };

export interface RunWholeEditOpts {
  projectId: string;
  steps: readonly PlanStep[];
  refusedUpfront?: readonly string[];
  planOpts?: {
    promise?: string;
    laughs?: LaughSpan[] | null;
    laughter?: { start: number; end: number }[] | null;
  };
  onProgress?: (text: string) => void;
}

export interface RunWholeEditResult {
  error?: string;
  results: StepResult[];
  stopped: boolean;
  after: string;
  doneMessage: string;
}

const REPLAN_AFTER_CLIP_CHANGE = new Set([
  "clean_noise",
  "follow_person",
  "sound_setting",
  "piece_volume",
  "zoom_piece",
  "frame_fit",
  "speed",
  "join_fade",
  "voice_loud",
  "fit_length",
  "cut_fillers",
  "tighten_pauses",
  "cut_words",
  "keep_laughs",
  "open_with_laugh",
  "zoom_laugh",
]);

/** Steps whose times were written on the video as it was when the plan was made. */
const CLOCK_CUTS = new Set(["cut_time", "keep_time", "cut_start"]);

const CLIP_MUTATING = new Set([
  "cut_start",
  "add_title",
  "fit_length",
  "keep_laughs",
  "cut_words",
  "cut_fillers",
  "tighten_pauses",
  "remove_piece",
  "move_piece",
  "trim_piece",
  "split_piece",
  "duplicate_piece",
]);

function applyCoachPickStep(pick: BestPart): boolean {
  let ok = false;
  useEditor.getState().update((draft) => {
    const parts = pick.pieces.flatMap((p) => partsOf(p));
    const h = hookIndex(pick.pieces);
    const screenWords = pick.screenWords;
    const wordsArg =
      screenWords && screenWords.trim() !== "" && currentBanner(draft) === null
        ? screenWords
        : undefined;
    if (h >= 1) {
      const hook = { start: pick.pieces[h].start, end: pick.pieces[h].end };
      ok = keepHookFirst(draft, hook, splitHook(parts, hook), wordsArg);
    } else {
      ok = keepPieces(draft, parts, wordsArg);
    }
  });
  return ok;
}

export async function runWholeEdit(opts: RunWholeEditOpts): Promise<RunWholeEditResult> {
  if (activeMoment() !== null) {
    return { error: "Close the open moment first.", results: [], stopped: false, after: "", doneMessage: "" };
  }

  const startState = useEditor.getState();
  if (!startState.project || startState.project.id !== opts.projectId) {
    return { error: "The video is no longer open.", results: [], stopped: false, after: "", doneMessage: "" };
  }

  const beforeProject = startState.project;
  const ownsTx = startState.beginTransaction();

  const results: StepResult[] = [];
  const appliedChanges: PlannedChange[] = [];
  let clipsChanged = false;
  const clockCuts: Span[] = [];
  let hadCutOrTitle = false;

  try {
    const outcome = await runJob("Applying edit plan", async (signal) => {
      for (const step of opts.steps) {
        if (signal.aborted) {
          results.push({ summary: step.summary, ok: false, reason: "Stopped." });
          continue;
        }

        const cur = useEditor.getState().project;
        if (!cur || cur.id !== opts.projectId) {
          results.push({ summary: step.summary, ok: false, reason: "The video was closed." });
          break;
        }

        opts.onProgress?.(`${step.summary}…`);

        if (step.kind === "coach_pick") {
          const ok = applyCoachPickStep(step.pick);
          if (ok) {
            clipsChanged = true;
            hadCutOrTitle = true;
            results.push({ summary: step.summary, ok: true });
          } else {
            results.push({ summary: step.summary, ok: false, reason: "Could not cut to those pieces." });
          }
          continue;
        }

        if (step.kind === "change" && step.change.type === "make_captions") {
          const err = await makeCaptionsNow({ signal, onProgress: (t) => opts.onProgress?.(t) });
          if (signal.aborted) {
            results.push({ summary: step.summary, ok: false, reason: "Stopped." });
          } else if (typeof err === "string") {
            results.push({ summary: step.summary, ok: false, reason: err });
          } else {
            results.push({ summary: step.summary, ok: true });
          }
          continue;
        }

        let change: PlannedChange;
        if (
          step.kind === "deferred" ||
          (clipsChanged && typeof step.raw.type === "string" && REPLAN_AFTER_CLIP_CHANGE.has(step.raw.type))
        ) {
          const replanned = planChanges(cur, [step.raw], opts.planOpts ?? {});
          if (replanned.changes.length === 0) {
            results.push({
              summary: step.summary,
              ok: false,
              reason: replanned.refused[0] ?? "Could not be done on the video as it is now.",
              nothing: isNothingToDo(replanned.refused[0]),
            });
            continue;
          }
          change = replanned.changes[0];
        } else {
          change = step.change;
        }

        // A later cut by time is moved for the cuts by time already made in this run,
        // so every step means the time the user saw when they asked.
        let clockRanges: Span[] = [];
        if (step.kind === "change" && CLOCK_CUTS.has(String(step.raw.type))) {
          if (change.type === "cut_words" || change.type === "fit_length") {
            clockRanges = change.ranges;
            const moved = shiftForEarlierCuts(change.ranges, clockCuts);
            if (moved.length === 0) {
              results.push({ summary: step.summary, ok: false, nothing: true, reason: "That part was already cut." });
              continue;
            }
            change = { ...change, ranges: moved };
          } else if (change.type === "cut_start") {
            clockRanges = [{ from: 0, to: change.seconds }];
          }
        }

        if (actionsOf([change]).length > 0) {
          const actRes = await runActionStep(change as ActionChange, signal);
          if (actRes.ok) {
            appliedChanges.push(change);
            if (change.type === "add_intro_picture") {
              clipsChanged = true;
            }
          }
          results.push({ summary: step.summary, ok: actRes.ok, reason: actRes.reason });
        } else {
          const beforeStep = videoPrint(cur);
          let skipped = 0;
          useEditor.getState().update((draft) => {
            skipped = applyChanges(draft, [change]);
          });
          const afterStep = useEditor.getState().project;
          if (!afterStep || videoPrint(afterStep) === beforeStep) {
            results.push({
              summary: step.summary,
              ok: false,
              reason: skipped > 0 ? "That cut could not be made there." : "Nothing changed.",
            });
          } else {
            appliedChanges.push(change);
            clockCuts.push(...clockRanges);
            if (CLIP_MUTATING.has(change.type)) {
              clipsChanged = true;
            }
            if (change.type === "cut_start" || change.type === "add_title" || change.type === "fit_length") {
              hadCutOrTitle = true;
            }
            results.push({ summary: step.summary, ok: true });
          }
        }
      }
    });

    const latest = useEditor.getState().project;
    if (latest && latest.id === opts.projectId) {
      useEditor.getState().select(null);
      if (hadCutOrTitle) {
        useEditor.getState().seek(0);
      } else {
        const layouts = layoutClips(latest.clips);
        const dur = layouts.reduce((m, l) => Math.max(m, l.end), 0);
        useEditor.getState().seek(Math.min(useEditor.getState().currentTime, dur));
      }
      if (openingChosen(beforeProject, latest, appliedChanges)) {
        usePromise.getState().lockOpening(latest.id, openingKey(latest));
      }
    }

    const stopped = outcome === "stopped";
    const after = latest ? videoPrint(latest) : "";
    const doneMessage = formatDoneMessage(results, opts.refusedUpfront ?? [], stopped);
    return { results, stopped, after, doneMessage };
  } finally {
    if (ownsTx) {
      useEditor.getState().endTransaction();
    }
  }
}

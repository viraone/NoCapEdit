import { useEditor } from "@/store/editorStore";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { layoutClips } from "@/lib/models/timeline";
import { videoPrint } from "@/lib/chat/planChanges";
import { changeForStep, CLIP_MUTATING } from "@/lib/chat/stepChange";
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
import { keepOnly, type LaughSpan, type Span } from "@/lib/chat/reelRanges";
import { isTimeCut, timeCutRanges, cutSentenceOffer, keptOutside } from "@/lib/chat/cutSentences";
import { allWords } from "@/lib/coach/editPiece";
import type { BestPart } from "@/lib/chat/chatBridge";
import { runActionStep, formatDoneMessage, blindFixReason, type StepResult } from "@/lib/chat/runPlanAction";
import type { VideoProject } from "@/lib/models/project";
import { endAtPause } from "@/lib/chat/quietEnd";
import { hasQuotedPart, startsOnSound } from "@/lib/chat/startOnSound";
import { rememberSpellings } from "@/lib/chat/rememberSpellings";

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
  /** Start from this project (captions already made) and skip the caption step: used to redo a plan. */
  startFrom?: VideoProject;
  /** With startFrom: the results of the first steps, which are already inside that project and are not run again. */
  doneBefore?: readonly StepResult[];
}

/** Kept parts that start or stop mid-sentence, with where they would start and end on whole sentences. */
export interface SentenceCheck {
  parts: Span[];
  notes: string[];
  changed: boolean;
  /** The project right before the cut: captions made, nothing cut yet. */
  snapshot: VideoProject;
  /** The project when the plan finished; the offer holds only while this is still the open one. */
  afterProject: VideoProject | null;
  /** The results of the steps that ran before the cut (they are already inside the snapshot). */
  before: StepResult[];
}

export interface RunWholeEditResult {
  error?: string;
  results: StepResult[];
  stopped: boolean;
  after: string;
  doneMessage: string;
  sentence?: SentenceCheck;
}

function clockText(t: number): string {
  const m = Math.floor(t / 60);
  const sec = t - m * 60;
  return `${m}:${sec.toFixed(2).padStart(5, "0")}`;
}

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
  let sentence: SentenceCheck | undefined;
  if (opts.startFrom) {
    const from = opts.startFrom;
    useEditor.getState().update(() => structuredClone(from));
  }
  const doneBefore = opts.startFrom ? opts.doneBefore ?? [] : [];
  let hadCutOrTitle = false;

  const hadNoCaptions = useEditor.getState().project?.cues.length === 0;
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

        if (results.length < doneBefore.length) {
          results.push(doneBefore[results.length]);
          continue;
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

        const got = changeForStep(cur, step, opts.steps, opts.planOpts ?? {}, { clipsChanged, clockCuts });
        if (!got.ok) {
          results.push(got.result);
          continue;
        }

        // Right before a "keep only these parts" cut, with captions for the whole video still
        // there, note which parts start or stop mid-sentence. Nothing is moved: it is an offer.
        if (
          step.kind === "change" &&
          step.raw.type === "keep_time" &&
          got.planned.type === "fit_length" &&
          !clipsChanged &&
          clockCuts.length === 0 &&
          cur.cues.length > 0
        ) {
          const total = layoutClips(cur.clips).reduce((m, l) => Math.max(m, l.end), 0);
          const gone = keptOutside(keepOnly(got.planned.ranges, total), total);
          const check = cutSentenceOffer(gone, allWords(cur.cues), total, clockText);
          if (check.notes.length > 0) {
            sentence = { ...check, snapshot: cur, afterProject: null, before: [...results] };
          }
        }

        // Right before a time cut, with captions for the whole video still there, note which
        // cuts start or stop mid-sentence. All time cuts are checked together because their
        // times are all on the video as it was. Nothing is moved: it is an offer.
        if (
          step.kind === "change" &&
          isTimeCut(step) &&
          !clipsChanged &&
          clockCuts.length === 0 &&
          cur.cues.length > 0 &&
          !sentence
        ) {
          const total = layoutClips(cur.clips).reduce((m, l) => Math.max(m, l.end), 0);
          const check = cutSentenceOffer(timeCutRanges(opts.steps), allWords(cur.cues), total, clockText);
          if (check.notes.length > 0) {
            sentence = { ...check, snapshot: cur, afterProject: null, before: [...results] };
          }
        }

        let change = got.change;
        const clockRanges = got.clockRanges;
        let summary = step.summary;

        if (change.type === "extend_piece") {
          const adjusted = await endAtPause(useEditor.getState().project!, change);
          change = adjusted;
          summary = adjusted.summary;
        }

        if (
          step.kind === "change" &&
          step.raw.type === "keep_time" &&
          change.type === "fit_length" &&
          hasQuotedPart(step.raw as Record<string, unknown>)
        ) {
          const onSound = await startsOnSound(useEditor.getState().project!, change, allWords(cur.cues));
          change = onSound.change;
          if (onSound.moved > 0) {
            const n = onSound.moved;
            summary +=
              n === 1
                ? " (1 part starts a little earlier, where its first word's sound begins)"
                : ` (${n} parts start a little earlier, where their first word's sound begins)`;
          }
        }

        if (actionsOf([change]).length > 0) {
          const actRes = await runActionStep(change as ActionChange, signal);
          if (actRes.ok) {
            appliedChanges.push(change);
            // keep_parts cuts the video into new pieces while it runs, so later steps are planned again.
            if (change.type === "add_intro_picture" || change.type === "keep_parts") {
              clipsChanged = true;
            }
          }
          results.push({ summary, ok: actRes.ok, reason: actRes.reason });
        } else {
          const beforeStep = videoPrint(cur);
          let skipped = 0;
          useEditor.getState().update((draft) => {
            skipped = applyChanges(draft, [change]);
          });
          const remembered = rememberSpellings([change]);
          const afterStep = useEditor.getState().project;
          if (!afterStep || videoPrint(afterStep) === beforeStep) {
            if (remembered > 0) {
              results.push({ summary, ok: true });
            } else {
              results.push({
                summary,
                ok: false,
                reason: skipped > 0 ? "That cut could not be made there." : "Nothing changed.",
              });
            }
          } else {
            appliedChanges.push(change);
            clockCuts.push(...clockRanges);
            if (CLIP_MUTATING.has(change.type)) {
              clipsChanged = true;
            }
            if (change.type === "cut_start" || change.type === "add_title" || change.type === "fit_length") {
              hadCutOrTitle = true;
            }
            results.push({ summary, ok: true });
          }
        }
      }

      // A spelling fix guessed before there were captions, that the new ones turn out not to need, is not a failure.
      if (hadNoCaptions) {
        for (const r of results) {
          if (r.ok || !r.summary.startsWith("Fix caption")) continue;
          const reason = blindFixReason("fix_caption", r.reason ?? "", true);
          if (reason !== r.reason) Object.assign(r, { reason, nothing: true });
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
    if (sentence) {
      sentence.afterProject = latest ?? null;
    }
    return { results, stopped, after, doneMessage, sentence: stopped ? undefined : sentence };
  } finally {
    if (ownsTx) {
      useEditor.getState().endTransaction();
    }
  }
}

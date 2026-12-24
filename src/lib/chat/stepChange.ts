import type { VideoProject } from "@/lib/models/project";
import type { PlanStep } from "@/lib/chat/wholeEdit";
import type { PlannedChange } from "@/lib/chat/changeTypes";
import type { Span, LaughSpan } from "@/lib/chat/reelRanges";
import type { StepResult } from "@/lib/chat/runPlanAction";
import { planChanges } from "@/lib/chat/planChanges";
import { shiftForEarlierCuts } from "@/lib/chat/oneClock";
import { isNothingToDo } from "@/lib/chat/runPlanAction";

export const REPLAN_AFTER_CLIP_CHANGE = new Set([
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
  "trim_to_words",
  "cut_part",
  "keep_laughs",
  "open_with_laugh",
  "zoom_laugh",
]);

/** Steps whose times were written on the video as it was when the plan was made. */
export const CLOCK_CUTS = new Set(["cut_time", "keep_time", "cut_start"]);

export const CLIP_MUTATING = new Set([
  "extend_piece",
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

export interface StepPlanOpts {
  promise?: string;
  laughs?: LaughSpan[] | null;
  laughter?: { start: number; end: number }[] | null;
}

/** What has happened earlier in this run. */
export interface StepClock {
  clipsChanged: boolean;
  clockCuts: readonly Span[];
}

export type StepChange =
  | { ok: true; planned: PlannedChange; change: PlannedChange; clockRanges: Span[] }
  | { ok: false; result: StepResult };

/** The change one plan step applies to the video as it is now (`cur`). Never touches the editor store.
 *  `planned` is the change after re-planning (block a); `change` is it after moving a cut by time for earlier cuts (block b). */
export function changeForStep(
  cur: VideoProject,
  step: Exclude<PlanStep, { kind: "coach_pick" }>,
  steps: readonly PlanStep[],
  planOpts: StepPlanOpts,
  clock: StepClock,
): StepChange {
  const { clipsChanged, clockCuts } = clock;

  let change: PlannedChange;
  const isFrameFitWithRange =
    step.raw.type === "frame_fit" &&
    typeof step.raw.from === "string" &&
    typeof step.raw.to === "string";

  const keep = step.raw.type === "keep_time" ? (step.raw as { keep?: unknown }).keep : null;
  const quotedKeep = Array.isArray(keep) && keep.some((k) => !!(k as { quote?: unknown } | null)?.quote);

  if (
    step.kind === "deferred" ||
    quotedKeep ||
    (clipsChanged &&
      typeof step.raw.type === "string" &&
      REPLAN_AFTER_CLIP_CHANGE.has(step.raw.type) &&
      !isFrameFitWithRange)
  ) {
    const replanned = planChanges(cur, [step.raw], planOpts);
    // One request can give several steps (they share its raw object): each takes its own change.
    const nth = steps
      .slice(0, steps.indexOf(step))
      .filter((s) => s.kind === "change" && s.raw === step.raw).length;
    const again = replanned.changes[nth];
    if (!again) {
      return {
        ok: false,
        result: {
          summary: step.summary,
          ok: false,
          reason: replanned.refused[0] ?? "Could not be done on the video as it is now.",
          nothing: isNothingToDo(replanned.refused[0]),
        },
      };
    }
    change = again;
  } else {
    change = step.change;
  }

  const planned = change;

  // A later cut by time is moved for the cuts by time already made in this run,
  // so every step means the time the user saw when they asked.
  let clockRanges: Span[] = [];
  if (step.kind === "change" && CLOCK_CUTS.has(String(step.raw.type))) {
    if (change.type === "cut_words" || change.type === "fit_length") {
      clockRanges = change.ranges;
      const moved = shiftForEarlierCuts(change.ranges, clockCuts as Span[]);
      if (moved.length === 0) {
        return {
          ok: false,
          result: { summary: step.summary, ok: false, nothing: true, reason: "That part was already cut." },
        };
      }
      change = { ...change, ranges: moved };
    } else if (change.type === "cut_start") {
      clockRanges = [{ from: 0, to: change.seconds }];
    }
  }

  return { ok: true, planned, change, clockRanges };
}

import type { VideoProject } from "@/lib/models/project";
import type { PlanStep } from "@/lib/chat/wholeEdit";
import { changeForStep, CLIP_MUTATING, type StepPlanOpts } from "@/lib/chat/stepChange";
import { applyChanges } from "@/lib/chat/applyChanges";
import { actionsOf } from "@/lib/chat/more";
import { videoPrint } from "@/lib/chat/planChanges";
import type { Span } from "@/lib/chat/reelRanges";

export interface PlanDraft {
  /** A copy of the project with every step that can be previewed applied. */
  draft: VideoProject;
  /** How many steps changed the copy. */
  shown: number;
  /** Summaries of the steps the preview cannot show, in plan order. */
  left: string[];
}

export function draftOfPlan(
  project: VideoProject,
  steps: readonly PlanStep[],
  planOpts?: StepPlanOpts,
): PlanDraft {
  const draft = structuredClone(project);
  let shown = 0;
  const left: string[] = [];
  let clipsChanged = false;
  const clockCuts: Span[] = [];
  let captionsMissing = false;

  for (const step of steps) {
    try {
      if (step.kind === "coach_pick") {
        left.push(step.summary);
        continue;
      }

      if (step.kind === "change" && step.change.type === "make_captions") {
        left.push(step.summary);
        captionsMissing = true;
        continue;
      }

      if (step.kind === "deferred" && captionsMissing) {
        left.push(step.summary);
        continue;
      }

      const got = changeForStep(draft, step, steps, planOpts ?? {}, { clipsChanged, clockCuts });
      if (!got.ok) {
        left.push(step.summary);
        continue;
      }

      if (actionsOf([got.change]).length > 0) {
        left.push(step.summary);
        continue;
      }

      const before = videoPrint(draft);
      applyChanges(draft, [got.change]);
      const after = videoPrint(draft);

      if (before === after) {
        left.push(step.summary);
        continue;
      }

      shown += 1;
      clockCuts.push(...got.clockRanges);
      if (CLIP_MUTATING.has(got.change.type)) {
        clipsChanged = true;
      }
    } catch {
      left.push(step.summary);
    }
  }

  return { draft, shown, left };
}

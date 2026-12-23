import { create } from "zustand";
import { useEditor } from "@/store/editorStore";
import { useReelChat } from "@/lib/chat/chatStore";
import { planChanges } from "@/lib/chat/planChanges";
import { runWholeEdit, type RunWholeEditOpts, type SentenceCheck } from "@/lib/chat/runWholeEdit";
import { isTimeCut } from "@/lib/chat/cutSentences";
import type { PlanStep } from "@/lib/chat/wholeEdit";

interface SentenceOfferState {
  offers: Record<number, SentenceCheck>;
  put(messageId: number, offer: SentenceCheck): void;
  clear(messageId: number): void;
}

export const useSentenceOffer = create<SentenceOfferState>((set, get) => ({
  offers: {},
  put: (messageId, offer) => {
    set({ offers: { ...get().offers, [messageId]: offer } });
  },
  clear: (messageId) => {
    const next = { ...get().offers };
    delete next[messageId];
    set({ offers: next });
  },
}));

export async function redoWholeSentences(opts: {
  projectId: string;
  messageId: number;
  steps: readonly PlanStep[];
  refusedUpfront?: readonly string[];
  planOpts?: RunWholeEditOpts["planOpts"];
  onProgress?: (text: string) => void;
}): Promise<string | null> {
  const offer = useSentenceOffer.getState().offers[opts.messageId];
  if (!offer || !offer.changed) {
    return "There is nothing to change.";
  }

  const project = useEditor.getState().project;
  if (!project || project.id !== opts.projectId) {
    return "The video is no longer open.";
  }

  if (project !== offer.afterProject) {
    useSentenceOffer.getState().clear(opts.messageId);
    return "The video has changed since, so ask again.";
  }

  const raw = {
    type: "keep_time",
    keep: offer.parts.map((p) => ({ from: p.from, to: p.to })),
  };
  const planned = planChanges(offer.snapshot, [raw], opts.planOpts ?? {});
  if (planned.changes.length === 0) {
    return planned.refused[0] ?? "That could not be done.";
  }

  const hasKeepTime = opts.steps.some(
    (step) => step.kind === "change" && step.raw.type === "keep_time"
  );

  let replaced = false;
  let newSteps: readonly PlanStep[];

  if (hasKeepTime) {
    newSteps = opts.steps.map((step) => {
      if (step.kind === "change" && step.raw.type === "keep_time") {
        replaced = true;
        return {
          kind: "change" as const,
          summary: planned.changes[0].summary,
          change: planned.changes[0],
          raw,
        };
      }
      return step;
    });
  } else {
    const timeCutIndices: number[] = [];
    opts.steps.forEach((step, i) => {
      if (isTimeCut(step)) {
        timeCutIndices.push(i);
      }
    });
    if (timeCutIndices.length > 0) {
      const firstIdx = timeCutIndices[0];
      const removeSet = new Set(timeCutIndices.slice(1));
      newSteps = opts.steps
        .map((step, i) => {
          if (i === firstIdx) {
            replaced = true;
            return {
              kind: "change" as const,
              summary: planned.changes[0].summary,
              change: planned.changes[0],
              raw,
            };
          }
          return step;
        })
        .filter((_, i) => !removeSet.has(i));
    } else {
      newSteps = opts.steps;
    }
  }

  if (!replaced) {
    return "There is nothing to change.";
  }

  useEditor.getState().undo();

  const out = await runWholeEdit({
    projectId: opts.projectId,
    steps: newSteps,
    refusedUpfront: opts.refusedUpfront,
    planOpts: opts.planOpts,
    onProgress: opts.onProgress,
    startFrom: offer.snapshot,
    doneBefore: offer.before,
  });

  if (out.sentence) {
    useSentenceOffer.getState().put(opts.messageId, out.sentence);
  } else {
    useSentenceOffer.getState().clear(opts.messageId);
  }

  useReelChat.getState().finishPlan(
    opts.projectId,
    opts.messageId,
    out.after,
    out.results,
    out.stopped,
    out.doneMessage
  );

  return out.error ?? null;
}

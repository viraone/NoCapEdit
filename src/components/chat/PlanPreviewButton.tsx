"use client";
import { useEffect, useState, type JSX } from "react";
import type { ChatMessage } from "@/lib/chat/chatStore";
import { useEditor } from "@/store/editorStore";
import { videoPrint } from "@/lib/chat/planChanges";
import { draftOfPlan } from "@/lib/chat/planDraft";
import { startPlanPreview, stopPreview, useChatPreview } from "@/lib/chat/previewDraft";
import { doneInfo } from "@/lib/chat/doneInfo";
import { usePromise } from "@/lib/coach/promiseStore";
import { laughterFor } from "@/lib/chat/chatLaughs";

function fmtTime(seconds: number): string {
  const total = Math.round(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function PlanPreviewButton({ projectId, message }: { projectId: string; message: ChatMessage }): JSX.Element | null {
  const proposal = message.proposal;
  const steps = proposal?.steps ?? [];
  const previewing = useChatPreview((s) => s.planId) === message.id;
  const [note, setNote] = useState<string | null>(null);
  const [lengths, setLengths] = useState<{ before: number; after: number } | null>(null);
  const [left, setLeft] = useState<string[]>([]);

  useEffect(() => () => {
    if (useChatPreview.getState().planId === message.id) {
      stopPreview();
    }
  }, [message.id]);

  if (!proposal || steps.length === 0) {
    return null;
  }

  const handleClick = () => {
    if (previewing) {
      stopPreview();
      return;
    }
    const project = useEditor.getState().project;
    if (!project || project.id !== projectId || videoPrint(project) !== proposal.basis) {
      setNote("The video changed since this suggestion. Ask again for a fresh one.");
      return;
    }
    const promise = usePromise.getState().byProject[projectId]?.promise;
    const made = draftOfPlan(project, steps, { promise, laughter: laughterFor(project) });
    if (made.shown === 0) {
      setNote("Nothing in this plan can be previewed.");
      return;
    }
    startPlanPreview(message.id, made.draft);
    const info = doneInfo(project, made.draft);
    setLengths({ before: info.before, after: info.after });
    setLeft(made.left);
    setNote(null);
  };

  const showLength =
    previewing &&
    lengths !== null &&
    Math.abs(lengths.before - lengths.after) >= 0.05;

  return (
    <span data-chat-preview className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        data-plan-preview
        onClick={handleClick}
        className="min-h-11 rounded bg-sys-gray4 px-3 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80"
      >
        {previewing ? "Stop preview" : "Preview"}
      </button>
      {showLength && (
        <span data-plan-preview-length className="text-[11px] text-label-2">
          {`Preview: ${fmtTime(lengths!.before)} → ${fmtTime(lengths!.after)}`}
        </span>
      )}
      {previewing && left.length > 0 && (
        <span data-plan-preview-left className="text-[11px] text-label-2">
          {`Not in the preview: ${left.join("; ")}`}
        </span>
      )}
      {note !== null && !previewing && (
        <span data-plan-preview-note className="text-[11px] text-sys-red">
          {note}
        </span>
      )}
    </span>
  );
}

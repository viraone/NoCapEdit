"use client";
import { useEditor } from "@/store/editorStore";
import { useReelChat, type ChatMessage } from "@/lib/chat/chatStore";
import { videoPrint } from "@/lib/chat/planChanges";
import { applyChanges } from "@/lib/chat/applyChanges";
import { rememberSpellings } from "@/lib/chat/rememberSpellings";
import { actionsOf } from "@/lib/chat/more";
import { doActions } from "@/lib/chat/doActions";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { layoutClips } from "@/lib/models/timeline";
import { makeCaptionsNow } from "@/lib/coach/makeCaptions";
import { PreviewButton } from "@/components/chat/PreviewButton";
import { usePromise } from "@/lib/coach/promiseStore";
import { openingKey, openingChosen } from "@/lib/coach/promise";
import { useRef, useState } from "react";
import { PlanCard } from "@/components/chat/PlanCard";
import { DoneCard } from "@/components/chat/DoneCard";
import { doneInfo } from "@/lib/chat/doneInfo";
import { useDoneFlash } from "@/lib/chat/doneFlash";
import { StoryCardLines } from "@/components/chat/StoryCardLines";

export function ChangeCard({ projectId, message }: { projectId: string; message: ChatMessage }) {
  const project = useEditor((s) => s.project);
  const [error, setError] = useState<string | null>(null);
  const [captionsRunning, setCaptionsRunning] = useState(false);
  const [captionsProgress, setCaptionsProgress] = useState("");
  const [captionsCancelling, setCaptionsCancelling] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const proposal = message.proposal;
  if (!proposal || !project || project.id !== projectId) return null;

  const steps = proposal.steps;
  const isMultiStepPlan = Boolean(
    steps &&
      (steps.length > 1 ||
        proposal.needsCaptionsFirst ||
        steps.some((s) => s.kind !== "change")),
  );
  if (isMultiStepPlan) {
    return <PlanCard projectId={projectId} message={message} />;
  }

  const hasChanges = proposal.changes.length > 0;
  const now = videoPrint(project);
  const isMakeCaptions =
    proposal.changes.length === 1 && proposal.changes[0].type === "make_captions";
  const isAllActions =
    proposal.changes.length > 0 &&
    actionsOf(proposal.changes).length === proposal.changes.length;

  let status: React.ReactNode = null;
  if (hasChanges) {
    if (isMakeCaptions && proposal.after) {
      status = <span className="text-[12px] text-label-2">Captions are ready.</span>;
    } else if (isAllActions && proposal.after) {
      status = <span className="text-[12px] text-label-2">Done.</span>;
    } else if (now === proposal.basis) {
      if (isMakeCaptions) {
        status = (
          <button
            type="button"
            data-chat-make-captions
            onClick={async () => {
              if (abortRef.current) return;
              if (activeMoment() !== null) {
                setError("Close the open moment first.");
                return;
              }
              const s = useEditor.getState();
              if (!s.project || s.project.id !== projectId) return;
              if (videoPrint(s.project) !== proposal.basis) return;

              const controller = new AbortController();
              abortRef.current = controller;
              setCaptionsRunning(true);
              setCaptionsProgress("");
              setCaptionsCancelling(false);
              setError(null);

              const result = await makeCaptionsNow({
                signal: controller.signal,
                onProgress: (text) => setCaptionsProgress(text),
              });
              abortRef.current = null;

              if (typeof result === "string") {
                setError(result);
                setCaptionsRunning(false);
                setCaptionsCancelling(false);
                return;
              }

              const newProject = useEditor.getState().project;
              if (newProject) {
                useReelChat.getState().markApplied(projectId, message.id, videoPrint(newProject));
                useReelChat.getState().send(projectId, "The captions are ready. Please go ahead with what I asked before.", newProject);
              }
              setCaptionsRunning(false);
              setCaptionsCancelling(false);
            }}
            className="rounded bg-sys-blue px-2 py-1 text-[12px] font-medium text-white hover:bg-sys-blue/90"
          >
            Make captions
          </button>
        );
      } else {
        status = (
          <>
            <button
              type="button"
              data-chat-apply
              onClick={() => {
                if (activeMoment() !== null) {
                  setError("Close the open moment first.");
                  return;
                }
                const s = useEditor.getState();
                if (!s.project || s.project.id !== projectId) return;
                if (videoPrint(s.project) !== proposal.basis) { setError("The video changed since this suggestion. Ask again for a fresh one."); return; }

                const before = s.project;

                const hadCutOrTitle = proposal.changes.some(
                  (c) => c.type === "cut_start" || c.type === "add_title"
                );

                let skipped = 0;
                s.update((draft) => {
                  skipped = applyChanges(draft, proposal.changes);
                });
                const remembered = rememberSpellings(proposal.changes);
                s.select(null);
                const actions = actionsOf(proposal.changes);

                const afterProject = useEditor.getState().project;
                if (actions.length === 0 && afterProject && videoPrint(afterProject) === videoPrint(before) && remembered === 0) {
                  setError("Nothing changed. That cut could not be made there.");
                  return;
                }

                const newProject = useEditor.getState().project;
                if (newProject) {
                  const done = doneInfo(before, newProject);
                  if (done.spot !== null) {
                    s.seek(done.spot);
                  } else if (hadCutOrTitle) {
                    s.seek(0);
                  } else {
                    const layouts = layoutClips(newProject.clips);
                    const newDuration = layouts.reduce((max, l) => Math.max(max, l.end), 0);
                    const currentTime = s.currentTime;
                    s.seek(Math.min(currentTime, newDuration));
                  }
                  useReelChat.getState().markApplied(projectId, message.id, videoPrint(newProject), done);
                  useDoneFlash.getState().flash(done.spot);
                  if (actions.length > 0) doActions(actions);
                  
                  if (skipped > 0) {
                    setError("Part of the cut could not be made there.");
                  }

                  if (openingChosen(before, newProject, proposal.changes)) {
                    usePromise.getState().lockOpening(newProject.id, openingKey(newProject));
                  }
                }
              }}
              className="rounded bg-sys-blue px-2 py-1 text-[12px] font-medium text-white hover:bg-sys-blue/90"
            >
              Apply
            </button>
            <button
              type="button"
              data-chat-no
              onClick={() => {
                useReelChat.getState().dismissProposal(projectId, message.id);
              }}
              className="rounded bg-sys-gray4 px-2 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80"
            >
              No
            </button>
          </>
        );
      }
    } else if (proposal.after && now === proposal.after) {
      if (isMakeCaptions) {
        status = <span className="text-[12px] text-label-2">Captions are ready.</span>;
      } else {
        status = <DoneCard count={proposal.changes.length} done={proposal.done} undoable={proposal.after !== proposal.basis} />;
      }
    } else {
      status = <span className="text-[12px] text-label-3">The video has changed since this was suggested. Ask again.</span>;
    }
  }

  if (captionsRunning && isMakeCaptions) status = null;

  return (
    <div className="mt-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2" data-chat-changes>
      {hasChanges && (
        <div className="mb-1">
          <p className="text-[12px] font-semibold text-white">Suggested changes</p>
          <ul className="ml-4 list-disc text-[12px] text-label-1">
            {proposal.changes.map((c, i) => (
              <li key={i}>
                {c.summary}
                {c.type === "post_story" && <StoryCardLines words={c.words} song={c.song} />}
              </li>
            ))}
          </ul>
        </div>
      )}
      {proposal.refused.length > 0 && proposal.changes.length === 0 && (
        <div className="mb-1 rounded border border-sys-red/30 bg-sys-red/10 p-2 space-y-0.5">
          <p className="text-[12px] font-bold text-sys-red">Not done. Nothing was changed in your video.</p>
          {proposal.refused.map((r, i) => (
            <p key={i} className="text-[12px] text-sys-red">{r}</p>
          ))}
        </div>
      )}
      {proposal.refused.length > 0 && proposal.changes.length > 0 && (
        <div className="mb-1 space-y-0.5">
          <p className="text-[11px] text-sys-red">These could not be done:</p>
          {proposal.refused.map((r, i) => (
            <p key={i} className="text-[11px] text-sys-red">{r}</p>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        {status}
        {hasChanges && !isMakeCaptions && now === proposal.basis && (
          <PreviewButton changes={proposal.changes} />
        )}
        {error && <span className="text-[11px] text-sys-red">{error}</span>}
      </div>
      {captionsRunning && (
        <div className="mt-1 flex items-center gap-2">
          <span data-chat-captions-progress className="text-[11px] text-label-2">{captionsProgress}</span>
          <button
            type="button"
            data-chat-captions-cancel
            onClick={() => {
              abortRef.current?.abort();
              setCaptionsCancelling(true);
            }}
            className="rounded bg-sys-gray4 px-2 py-1 text-[11px] font-medium text-label-1 hover:bg-sys-gray4/80"
          >
            Cancel
          </button>
          {captionsCancelling && (
            <span className="text-[11px] text-label-3">Cancelling… this stops at the next safe point.</span>
          )}
        </div>
      )}
    </div>
  );
}

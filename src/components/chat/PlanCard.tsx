"use client";
import { PlanPreviewButton } from "@/components/chat/PlanPreviewButton";
import { useState } from "react";
import { useEditor } from "@/store/editorStore";
import { useReelChat, type ChatMessage } from "@/lib/chat/chatStore";
import { videoPrint } from "@/lib/chat/planChanges";
import { runWholeEdit } from "@/lib/chat/runWholeEdit";
import { stopNow } from "@/lib/chat/runJobs";
import { usePromise } from "@/lib/coach/promiseStore";
import { laughterFor } from "@/lib/chat/chatLaughs";
import { doneHeader } from "@/lib/chat/runPlanAction";
import { useSentenceOffer } from "@/lib/chat/sentenceOffer";
import { SentenceOfferBox } from "@/components/chat/SentenceOfferBox";
import { DoneCard } from "@/components/chat/DoneCard";
import { doneInfo } from "@/lib/chat/doneInfo";
import { useDoneFlash } from "@/lib/chat/doneFlash";
import { NotInPlanList } from "@/components/chat/NotInPlanList";
import { LengthClashBox } from "@/components/chat/LengthClashBox";
import { LengthNote } from "@/components/chat/LengthNote";

export function PlanCard({ projectId, message }: { projectId: string; message: ChatMessage }) {
  const project = useEditor((s) => s.project);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);

  const proposal = message.proposal;
  if (!proposal || !project || project.id !== projectId) return null;

  const steps = proposal.steps ?? [];
  const results = proposal.results;
  const now = videoPrint(project);

  const handleApply = async () => {
    if (running) return;
    const s = useEditor.getState();
    if (!s.project || s.project.id !== projectId) return;
    if (videoPrint(s.project) !== proposal.basis) {
      setError("The video changed since this suggestion. Ask again for a fresh one.");
      return;
    }
    setRunning(true);
    setProgress("Starting…");
    setError(null);
    const promise = usePromise.getState().byProject[projectId]?.promise;
    const before = s.project;
    const out = await runWholeEdit({
      projectId,
      steps,
      refusedUpfront: proposal.refused,
      planOpts: { promise, laughter: laughterFor(s.project) },
      onProgress: (text) => setProgress(text),
    });
    setRunning(false);
    if (out.sentence) {
      useSentenceOffer.getState().put(message.id, out.sentence);
    } else {
      useSentenceOffer.getState().clear(message.id);
    }
    if (out.error) {
      setError(out.error);
      return;
    }
    const afterProject = useEditor.getState().project;
    const done = afterProject ? doneInfo(before, afterProject) : undefined;
    useReelChat.getState().finishPlan(projectId, message.id, out.after, out.results, out.stopped, out.doneMessage, done);
    if (done && done.spot !== null) {
      useEditor.getState().seek(done.spot);
      useDoneFlash.getState().flash(done.spot);
    }
  };

  return (
    <div className="mt-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2 space-y-1.5" data-chat-changes data-chat-plan>
      {results && results.length > 0 ? (
        <>
          {(() => {
            const doneCount = results.filter((r) => r.ok).length;
            return (
              <>
                <p className="text-[12px] font-semibold text-white">
                  {doneHeader(results, proposal.refused ?? [], proposal.stopped === true)}
                </p>
                <ul className="space-y-0.5 text-[12px]" data-chat-plan-results>
                  {results.map((r, i) =>
                    r.ok ? (
                      <li key={i} className="text-[#5fe0a8]">✓ {r.summary}</li>
                    ) : !r.ok && r.nothing ? (
                      <li key={i} className="text-white/50" data-chat-plan-nothing>– {r.summary}{r.reason ? ` — ${r.reason}` : ""}</li>
                    ) : (
                      <li key={i} className="text-sys-red">✗ {r.summary}{r.reason ? ` — ${r.reason}` : ""}</li>
                    )
                  )}
                </ul>
                <SentenceOfferBox
                  projectId={projectId}
                  messageId={message.id}
                  steps={steps}
                  refusedUpfront={proposal.refused}
                  planOpts={{
                    promise: usePromise.getState().byProject[projectId]?.promise,
                    laughter: laughterFor(project),
                  }}
                />
                {proposal.refused.length > 0 && (
                  <div className="space-y-0.5">
                    <p className="text-[11px] text-sys-red">Could not do:</p>
                    {proposal.refused.map((r, i) => (
                      <p key={i} className="text-[11px] text-sys-red">• {r}</p>
                    ))}
                  </div>
                )}
                <NotInPlanList missed={message.missed} />
                <LengthNote message={message} />
                {doneCount > 0 && proposal.after && now === proposal.after && (
                  <DoneCard count={doneCount} done={proposal.done} undoable={proposal.after !== proposal.basis} />
                )}
              </>
            );
          })()}
        </>
      ) : (
        <>
          {steps.length > 0 && (
            <>
              <p className="text-[12px] font-semibold text-white">Edit plan ({steps.length} {steps.length === 1 ? "step" : "steps"})</p>
              <ol className="ml-4 list-decimal space-y-0.5 text-[12px] text-label-1">
                {steps.map((s, i) => (
                  <li key={i}>{s.summary}</li>
                ))}
              </ol>
            </>
          )}
          {proposal.refused.length > 0 && (
            <div className="space-y-0.5">
              <p className="text-[11px] text-sys-red">Could not do:</p>
              {proposal.refused.map((r, i) => (
                <p key={i} className="text-[11px] text-sys-red">• {r}</p>
              ))}
            </div>
          )}
          <LengthClashBox projectId={projectId} message={message} />
          {message.added && message.added.length > 0 ? (
            <p data-chat-added className="text-[11px] text-label-2">Added on a second look: {message.added.join("; ")}</p>
          ) : null}
          <NotInPlanList missed={message.missed} />
          <LengthNote message={message} />
          <div className="flex flex-wrap items-center gap-2">
            {running ? (
              <>
                <span data-chat-plan-progress className="text-[11px] text-label-2">{progress || "Working…"}</span>
                <button type="button" data-chat-plan-stop onClick={() => stopNow()} className="min-h-11 rounded bg-sys-gray4 px-3 py-1 text-[12px] font-medium text-white hover:bg-sys-gray4/80">Stop</button>
              </>
            ) : steps.length > 0 && now === proposal.basis ? (
              <>
                <button type="button" data-chat-apply onClick={handleApply} className="min-h-11 rounded bg-sys-blue px-3 py-1 text-[12px] font-medium text-white hover:bg-sys-blue/90">Apply</button>
                <PlanPreviewButton projectId={projectId} message={message} />
                <button type="button" data-chat-no onClick={() => useReelChat.getState().dismissProposal(projectId, message.id)} className="min-h-11 rounded bg-sys-gray4 px-3 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80">No</button>
              </>
            ) : steps.length > 0 ? (
              <span className="text-[12px] text-label-3">The video has changed since this was suggested. Ask again.</span>
            ) : null}
            {error && <span className="text-[11px] text-sys-red">{error}</span>}
          </div>
        </>
      )}
    </div>
  );
}

"use client";
import { useEditor } from "@/store/editorStore";
import { useReelChat, type ChatMessage } from "@/lib/chat/chatStore";
import { videoPrint } from "@/lib/chat/planChanges";
import { applyChanges } from "@/lib/chat/applyChanges";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { layoutClips } from "@/lib/models/timeline";
import { useState } from "react";

export function ChangeCard({ projectId, message }: { projectId: string; message: ChatMessage }) {
  const project = useEditor((s) => s.project);
  const [error, setError] = useState<string | null>(null);

  const proposal = message.proposal;
  if (!proposal || !project || project.id !== projectId) return null;

  const hasChanges = proposal.changes.length > 0;
  const now = videoPrint(project);

  let status: React.ReactNode = null;
  if (hasChanges) {
    if (now === proposal.basis) {
      status = (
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
            if (videoPrint(s.project) !== proposal.basis) return;

            s.update((draft) => {
              applyChanges(draft, proposal.changes);
            });
            s.select(null);

            const newProject = useEditor.getState().project;
            if (newProject) {
              const layouts = layoutClips(newProject.clips);
              const newDuration = layouts.reduce((max, l) => Math.max(max, l.end), 0);
              const currentTime = s.currentTime;
              s.seek(Math.min(currentTime, newDuration));
              useReelChat.getState().markApplied(projectId, message.id, videoPrint(newProject));
            }
          }}
          className="rounded bg-sys-blue px-2 py-1 text-[12px] font-medium text-white hover:bg-sys-blue/90"
        >
          Apply
        </button>
      );
    } else if (proposal.after && now === proposal.after) {
      status = <span className="text-[12px] text-label-2">Applied. Press Undo to take it back.</span>;
    } else {
      status = <span className="text-[12px] text-label-3">The video has changed since this was suggested. Ask again.</span>;
    }
  }

  return (
    <div className="mt-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2" data-chat-changes>
      {hasChanges && (
        <div className="mb-1">
          <p className="text-[12px] font-semibold text-white">Suggested changes</p>
          <ul className="ml-4 list-disc text-[12px] text-label-1">
            {proposal.changes.map((c, i) => (
              <li key={i}>{c.summary}</li>
            ))}
          </ul>
        </div>
      )}
      {proposal.refused.length > 0 && (
        <div className="mb-1 space-y-0.5">
          {proposal.refused.map((r, i) => (
            <p key={i} className="text-[11px] text-label-3">{r}</p>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        {status}
        {error && <span className="text-[11px] text-sys-red">{error}</span>}
      </div>
    </div>
  );
}

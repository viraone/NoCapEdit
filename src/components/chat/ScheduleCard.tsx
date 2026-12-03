"use client";
import { useEditor } from "@/store/editorStore";
import { useReelChat, type ChatMessage } from "@/lib/chat/chatStore";
import { videoPrint } from "@/lib/chat/planChanges";
import { pendingChanges } from "@/lib/chat/timelineMarks";
import { planSchedule } from "@/lib/chat/planSchedule";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { scheduleBridge } from "@/lib/schedule/scheduleBridge";
import { useScheduleWindow } from "@/lib/schedule/scheduleStore";
import { useMemo, useState } from "react";

export function ScheduleCard({ projectId, message }: { projectId: string; message: ChatMessage }) {
  const project = useEditor((s) => s.project);
  const thread = useReelChat((s) => s.threads[projectId]);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);

  const typed = useMemo(() => {
    if (!thread) return "";
    const idx = thread.findIndex((m) => m.id === message.id);
    const before = idx < 0 ? thread : thread.slice(0, idx);
    return before.filter((m) => m.role === "you").map((m) => m.text).join("\n");
  }, [thread, message.id]);

  const plan = useMemo(
    () => (message.schedule ? planSchedule(message.schedule.raw, typed, now) : null),
    [message.schedule, typed, now],
  );

  const schedule = message.schedule;
  if (!schedule || !scheduleBridge() || !project || project.id !== projectId) return null;

  const pending = pendingChanges(thread, videoPrint(project));
  const hasPending = pending.length > 0;

  return (
    <div className="mt-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2" data-chat-schedule>
      <div className="mb-1">
        <p className="text-[12px] font-semibold text-white">Schedule this video as a Story</p>
        {plan && (
          <ul className="ml-4 list-disc text-[12px] text-label-1">
            {plan.lines.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        )}
      </div>
      {plan && plan.refused.length > 0 && (
        <div className="mb-1 space-y-0.5">
          <p className="text-[11px] text-label-3">Left out:</p>
          {plan.refused.map((r, i) => (
            <p key={i} className="text-[11px] text-label-3">{r}</p>
          ))}
        </div>
      )}
      {hasPending && (
        <p className="mb-1 text-[11px] text-label-3">
          The suggested changes are not applied: the video is scheduled as it is now.
        </p>
      )}
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-chat-fill-schedule
          onClick={() => {
            if (activeMoment() !== null) {
              setError("Close the open moment first.");
              return;
            }
            const t = Date.now();
            const fresh = planSchedule(schedule.raw, typed, t);
            if (plan && plan.wanted.at !== 0 && fresh.wanted.at === 0) {
              setNow(t);
              setError("That time has passed. Press again to fill the form without it, or ask for a new time.");
              return;
            }
            setError(null);
            useScheduleWindow.getState().showStory(fresh.wanted);
          }}
          className="rounded bg-sys-blue px-2 py-1 text-[12px] font-medium text-white hover:bg-sys-blue/90"
        >
          Fill the Schedule form
        </button>
        {error && <span className="text-[11px] text-sys-red">{error}</span>}
      </div>
      <p className="mt-1 text-[11px] text-label-3">
        This makes the video and fills the form. Nothing is scheduled until you press Schedule there.
      </p>
    </div>
  );
}

"use client";

import { useState } from "react";
import { useEditor } from "@/store/editorStore";
import { isTikTok } from "@/lib/coach/audience";
import { REMINDERS, tickedFor, setTick, unticked } from "@/lib/coach/tiktokReminders";
import { useReminderBus } from "@/lib/coach/reminderBus";

export function TikTokReminders({ defaultOpen }: { defaultOpen?: boolean }) {
  const project = useEditor((s) => s.project);
  const [, setTickCounter] = useState(0);

  if (!project) return null;
  if (!isTikTok(project)) return null;

  const ticked = tickedFor(project);
  const remaining = unticked(ticked);
  const allConfirmed = remaining === 0;

  const handleToggle = (id: (typeof REMINDERS)[number]["id"], on: boolean) => {
    setTick(project, id, on);
    useReminderBus.getState().bump();
    setTickCounter((c) => c + 1);
  };

  return (
    <details
      data-tiktok-reminders
      open={defaultOpen}
      className="mt-3 rounded-xl border border-sys-gray4 bg-sys-gray5 p-4"
    >
      <summary className="cursor-pointer">
        <span className="text-[15px] font-semibold text-white">Before you post</span>{" "}
        <span
          className={`text-[13px] font-medium ${
            allConfirmed ? "text-sys-green" : "text-sys-amber"
          }`}
        >
          {allConfirmed ? "All confirmed" : `${remaining} to confirm`}
        </span>
      </summary>

      <div className="mt-2 max-h-[30vh] space-y-2 overflow-y-auto">
        {REMINDERS.map((r) => (
          <label key={r.id} className="flex items-start gap-3 py-1.5">
            <input
              type="checkbox"
              checked={ticked.includes(r.id)}
              onChange={(e) => handleToggle(r.id, e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0"
            />
            <span className="min-w-0 flex-1 text-[14px] leading-snug font-medium text-white">
              {r.text}
            </span>
          </label>
        ))}
      </div>

      <p className="mt-2 text-[13px] text-label-3">
        Only you can answer these. New footage asks again.
      </p>
    </details>
  );
}

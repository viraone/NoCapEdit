"use client";

import { useState } from "react";
import { scheduleBridge, type ScheduleTemplate } from "@/lib/schedule/scheduleBridge";

const DAY_LABELS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function formatTime(time: string): string {
  const [hh, mm] = time.split(":").map(Number);
  const d = new Date(2000, 0, 1, hh, mm);
  return d.toLocaleString([], { hour: "numeric", minute: "2-digit" });
}

function keepsLine(t: ScheduleTemplate): string {
  const parts: string[] = [];
  if (t.options.linkUrl) parts.push(t.options.linkLabel || "link");
  if (t.options.music) parts.push(`${t.options.music.title} by ${t.options.music.artist}`);
  if (t.options.mentions.length > 0) parts.push(`${t.options.mentions.length} mentions`);
  return parts.join(", ");
}

export function ScheduleTemplates({
  templates,
  onUse,
  disabled,
}: {
  templates: ScheduleTemplate[];
  onUse: (t: ScheduleTemplate) => void;
  disabled?: boolean;
}) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  if (templates.length === 0) return null;

  const remove = (t: ScheduleTemplate) => {
    if (confirmingId !== t.id) {
      setConfirmingId(t.id);
      return;
    }
    setConfirmingId(null);
    const api = scheduleBridge();
    if (!api) return;
    api.removeTemplate(t.id).catch(() => undefined);
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-3">
      <p className="text-[13px] font-semibold text-white">Weekly templates</p>
      <p className="mt-1 text-[11px] text-white/40">
        Keeps the settings, not the picture. You add each week&apos;s picture. A reminder shows the day before while
        NoCap Edit is open.
      </p>
      <div className="mt-2 flex flex-col gap-2">
        {templates.map((t) => (
          <div key={t.id} className="rounded-xl border border-white/10 p-2">
            <p className="truncate text-[13px] text-white">{t.name}</p>
            <p className="text-[11px] text-white/50">
              {DAY_LABELS[t.weekday]} {formatTime(t.time)}
            </p>
            {keepsLine(t) && <p className="mt-1 text-[11px] text-white/40">{keepsLine(t)}</p>}
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                data-schedule-template-use
                disabled={disabled}
                onClick={() => onUse(t)}
                className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10 disabled:opacity-50"
              >
                New from this
              </button>
              <button
                type="button"
                data-schedule-template-remove
                onClick={() => remove(t)}
                className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10"
              >
                {confirmingId === t.id ? "Really remove?" : "Remove"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

"use client";
import { useEffect, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { useCoach } from "@/lib/coach/coachStore";
import { coachPrint } from "@/lib/coach/banner";
import { measureLines } from "@/lib/coach/hookVerdict";
import { BannerIdeas } from "@/components/chat/BannerIdeas";

export function HookReport() {
  const project = useEditor((s) => s.project);
  const projectId = useCoach((s) => s.projectId);
  const status = useCoach((s) => s.status);
  const measures = useCoach((s) => s.measures);
  const verdict = useCoach((s) => s.verdict);
  const stills = useCoach((s) => s.stills);
  const ai = useCoach((s) => s.ai);
  const aiBy = useCoach((s) => s.aiBy);
  const aiNote = useCoach((s) => s.aiNote);
  const error = useCoach((s) => s.error);
  const print = useCoach((s) => s.print);

  const [open, setOpen] = useState(true);

  useEffect(() => {
    if (project && project.clips.length > 0 && projectId !== project.id) {
      useCoach.getState().run();
    } else if (status === "idle") {
      useCoach.getState().run();
    }
  }, [project, projectId, status]);

  if (!project || project.clips.length === 0) return null;

  const lines = measures ? measureLines(measures) : [];
  const stale = status === "done" && coachPrint(project) !== print;

  return (
    <div className="mt-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2" data-hook-report>
      <button
        type="button"
        data-hook-toggle
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between"
      >
        <span className="text-[12px] font-semibold text-white">Hook report</span>
        {verdict && (
          <span
            data-hook-verdict={verdict.level}
            className={
              "rounded-full px-2 py-0.5 text-[10px] font-medium " +
              (verdict.level === "weak"
                ? "bg-sys-red/20 text-sys-red"
                : verdict.level === "okay"
                  ? "bg-amber-500/20 text-amber-400"
                  : "bg-green-500/20 text-green-400")
            }
          >
            {verdict.level === "weak" ? "Weak" : verdict.level === "okay" ? "Okay" : "Strong"}
          </span>
        )}
      </button>

      {open && (
        <div className="mt-2 space-y-2">
          {status === "measuring" && (
            <p className="text-[12px] text-label-1">Measuring the opening...</p>
          )}
          {status === "asking" && (
            <p className="text-[12px] text-label-1">The Mac Studio is looking at the opening...</p>
          )}
          {status === "error" && (
            <p className="text-[12px] text-sys-red">{error}</p>
          )}

          {lines.length > 0 && (
            <div className="grid grid-cols-2 gap-x-3 gap-y-1">
              {lines.map((l) => (
                <div key={l.label} data-hook-line={l.label}>
                  <p className="text-[10px] text-label-3">{l.label}</p>
                  <p className="text-[12px] text-white">{l.value}</p>
                </div>
              ))}
            </div>
          )}

          {verdict && verdict.bad.length > 0 && (
            <ul className="space-y-0.5">
              {verdict.bad.map((b, i) => (
                <li key={i} className="flex items-start gap-1.5 text-[12px] text-label-1">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-sys-red" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          )}
          {verdict && verdict.good.length > 0 && (
            <ul className="space-y-0.5">
              {verdict.good.map((g, i) => (
                <li key={i} className="flex items-start gap-1.5 text-[12px] text-label-1">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-green-500" />
                  <span>{g}</span>
                </li>
              ))}
            </ul>
          )}

          {stills.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {stills.map((s) => (
                <div key={s.time} className="shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    data-hook-still
                    src={s.jpeg}
                    alt=""
                    className="h-[80px] w-auto rounded object-cover"
                  />
                  <p className="mt-0.5 text-[10px] text-label-3">{s.time.toFixed(1)} s</p>
                </div>
              ))}
            </div>
          )}

          {ai && (
            <div data-hook-ai className="space-y-1">
              <p className="text-[12px] font-semibold text-white">Coach, from the pictures ({aiBy})</p>
              <p className="text-[12px] text-label-1">{ai.sees}</p>
              <p className="text-[12px] text-label-1">{ai.why}</p>
              {ai.fixes.length > 0 && (
                <ol className="ml-4 list-decimal text-[12px] text-label-1">
                  {ai.fixes.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ol>
              )}
            </div>
          )}

          <BannerIdeas />

          {aiNote && (
            <p data-hook-note className="text-[11px] text-label-3">{aiNote}</p>
          )}

          {stale && (
            <p data-hook-stale className="text-[11px] text-label-3">The video changed since this report.</p>
          )}

          {(status === "done" || status === "error") && (
            <button
              type="button"
              data-hook-again
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => useCoach.getState().run()}
              className="rounded bg-sys-blue px-2 py-1 text-[12px] font-medium text-white hover:bg-sys-blue/90"
            >
              Measure again
            </button>
          )}

          <p className="text-[10px] text-label-3">
            Numbers are rules of thumb, not official Instagram targets, and no score can predict views.
          </p>
        </div>
      )}
    </div>
  );
}

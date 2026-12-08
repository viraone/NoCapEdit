"use client";
import ProblemLogButton from "@/components/errors/ProblemLogButton";
import { useEffect, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { useCoach } from "@/lib/coach/coachStore";
import { coachPrint } from "@/lib/coach/banner";
import { measureLines } from "@/lib/coach/hookVerdict";
import { BannerIdeas } from "@/components/chat/BannerIdeas";
import { HookHero, HookNumbers } from "@/components/chat/HookHero";
import { HookSeconds } from "@/components/chat/HookSeconds";
import { HookChecks } from "@/components/chat/HookChecks";
import { HookOpening } from "@/components/chat/HookOpening";
import HookFixes from "@/components/chat/HookFixes";
import { PromiseCard } from "@/components/chat/PromiseCard";
import { aiName } from "@/lib/chat/chatBridge";
import { isTikTok } from "@/lib/coach/audience";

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
  const tiktok = isTikTok(project);

  return (
    <div className="mt-2 rounded-xl border border-coach-line bg-coach-bg p-2" data-hook-report>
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
        <div className="mt-2 space-y-2.5">
          {status === "measuring" && (
            <p className="text-[12px] text-coach-mute">Measuring the opening...</p>
          )}
          {status === "asking" && (
            <p className="text-[12px] text-coach-mute">{aiName()} is looking at the opening...</p>
          )}
          {status === "error" && (
            <p className="text-[12px] text-sys-red">{error}</p>
          )}
          {status === "error" && <ProblemLogButton />}

          {lines.length > 0 && verdict && (
            <>
              <HookHero verdict={verdict} onAgain={() => useCoach.getState().run()} />
              {stills.length > 0 && <HookSeconds stills={stills} measures={measures!} />}
              <HookNumbers lines={lines} measures={measures!} toFix={verdict.bad.length} />
              <HookChecks measures={measures!} />
              {!tiktok && <HookOpening measures={measures!} />}
            </>
          )}

          <PromiseCard />

          {ai && lines.length > 0 && verdict && (
            <HookFixes ai={ai} source={aiBy ?? ""} />
          )}

          <BannerIdeas />

          {aiNote && (
            <p data-hook-note className="text-[11px] text-coach-mute">{aiNote}</p>
          )}

          {stale && (
            <div data-hook-stale className="flex items-center gap-3 rounded-[10px] border border-coach-line px-3 py-2">
              <span className="text-[13px] text-coach-warn">The video changed since this report, so the numbers above may be out of date.</span>
              <button
                type="button"
                data-hook-stale-again
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => useCoach.getState().run()}
                className="rounded bg-sys-blue px-2 py-1 text-[13px] font-medium text-white hover:bg-sys-blue/90"
              >
                Measure again
              </button>
            </div>
          )}

          {(status === "done" || status === "error") && !(lines.length > 0 && verdict) && (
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

          <p className="text-[10px] text-coach-mute">
            Numbers are rules of thumb, not official {tiktok ? "TikTok" : "Instagram"} targets, and no score can predict views.
          </p>
        </div>
      )}
    </div>
  );
}

"use client";
import { PickModelButton } from "@/components/chat/PickModelButton";
import ProblemLogButton from "@/components/errors/ProblemLogButton";
import { useState } from "react";
import { useEditor } from "@/store/editorStore";
import { useCoach } from "@/lib/coach/coachStore";
import { measureAgain } from "@/lib/coach/measureWindow";
import { watchedLine } from "@/lib/coach/watchVideo";
import { coachPrint } from "@/lib/coach/banner";
import { measureLines } from "@/lib/coach/hookVerdict";
import { BannerIdeas } from "@/components/chat/BannerIdeas";
import { HookHero, HookNumbers } from "@/components/chat/HookHero";
import { HookSeconds } from "@/components/chat/HookSeconds";
import { HookChecks } from "@/components/chat/HookChecks";
import { HookOpening } from "@/components/chat/HookOpening";
import HookFixes from "@/components/chat/HookFixes";
import { PromiseCard } from "@/components/chat/PromiseCard";
import { HookWaiting, HookUnfinished } from "@/components/chat/HookWaiting";
import { hookPhase, pendingChecks } from "@/lib/coach/hookWaiting";
import { coachAvailable, aiName } from "@/lib/chat/chatBridge";
import { isTikTok } from "@/lib/coach/audience";
import { NoReportYet } from "@/components/chat/NoReportYet";
import type { ReactNode } from "react";

export function HookReport({ card }: { card?: ReactNode }) {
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
  const startedAt = useCoach((s) => s.startedAt);
  const watched = useCoach((s) => s.watched);
  const watchStep = useCoach((s) => s.watchStep);
  const watchNote = useCoach((s) => s.watchNote);

  const [open, setOpen] = useState(true);

  if (!project || project.clips.length === 0) return null;

  if (projectId !== project.id || status === "idle") return <NoReportYet />;

  const lines = measures ? measureLines(measures) : [];
  const stale = status === "done" && coachPrint(project) !== print;
  const tiktok = isTikTok(project);
  const phase = hookPhase({ status, hasVerdict: !!verdict, hasAi: !!ai, canAsk: coachAvailable() });
  const pending = measures ? pendingChecks(measures) : [];
  const unfinishedTitle = aiNote ? aiNote.replace(/\.$/, "") : "The check did not finish";

  return (
    <div className="mt-2 rounded-xl border border-coach-line bg-coach-bg p-2" data-hook-report>
      <button
        type="button"
        data-hook-toggle
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between"
      >
        <span className="text-[13px] font-semibold text-white">Hook Report</span>
        {phase === "checking" ? (
          <span
            data-hook-checking
            className="rounded-full bg-coach-blue/20 px-3 py-1 text-[13px] font-medium text-[#8fb8ff]"
          >
            Checking…
          </span>
        ) : phase === "unfinished" && verdict ? (
          <span
            data-hook-verdict={verdict.level}
            className="rounded-full bg-coach-warn/20 px-3 py-1 text-[13px] font-medium text-coach-warn"
          >
            Not finished
          </span>
        ) : verdict ? (
          <span
            data-hook-verdict={verdict.level}
            className={
              "rounded-full px-3 py-1 text-[13px] font-medium " +
              (verdict.level === "weak"
                ? "bg-sys-red/20 text-sys-red"
                : verdict.level === "okay"
                  ? "bg-amber-500/20 text-amber-400"
                  : "bg-green-500/20 text-green-400")
            }
          >
            {verdict.level === "weak" ? "Weak" : verdict.level === "okay" ? "Okay" : "Strong"}
          </span>
        ) : null}
      </button>

      {open && (
        <div className="mt-2 space-y-2.5">
          {watched ? (
            <p data-testid="coach-watched" className="text-[13px] text-white">{watchedLine(watched)}</p>
          ) : watchNote ? (
            <p data-testid="coach-watched" className="text-[13px] text-coach-mute">{watchNote}</p>
          ) : null}
          {phase === "checking" && (
            <>
              <HookWaiting
                stage={status === "asking" ? "asking" : "measuring"}
                ai={aiName()}
                startedAt={startedAt}
                verdict={verdict}
                pending={pending}
                watchStep={watchStep}
              />
              {card}
              {stills.length > 0 && measures && <HookSeconds stills={stills} measures={measures} />}
            </>
          )}
          {status === "error" && (
            <p className="text-[13px] text-sys-red">{error}</p>
          )}
          {status === "error" && <ProblemLogButton />}
          {status === "error" && card}

          {phase === "unfinished" && measures && verdict && (
            <>
              <HookUnfinished
                title={unfinishedTitle}
                verdict={verdict}
                pending={pending}
                onAgain={() => measureAgain()}
                extra={<PickModelButton note={aiNote} />}
              />
              {card}
              {stills.length > 0 && <HookSeconds stills={stills} measures={measures} />}
              <HookNumbers lines={lines} measures={measures} toFix={verdict.bad.length} />
              <HookChecks measures={measures} />
              {!tiktok && <HookOpening measures={measures} />}
            </>
          )}

          {phase === "final" && lines.length > 0 && verdict && (
            <>
              <HookHero verdict={verdict} onAgain={() => measureAgain()} by={ai ? (aiBy ?? "") : ""} />
              {card}
              {stills.length > 0 && <HookSeconds stills={stills} measures={measures!} />}
              <HookNumbers lines={lines} measures={measures!} toFix={verdict.bad.length} />
              <HookChecks measures={measures!} />
              {!tiktok && <HookOpening measures={measures!} />}
            </>
          )}

          {phase !== "checking" && phase !== "unfinished" && phase !== "final" && status !== "error" && card}

          <PromiseCard />

          {ai && lines.length > 0 && verdict && (
            <HookFixes ai={ai} source={aiBy ?? ""} />
          )}

          <BannerIdeas />

          {aiNote && phase !== "unfinished" && (
            <p data-hook-note className="text-[13px] text-coach-mute">{aiNote}<PickModelButton note={aiNote} /></p>
          )}

          {stale && (
            <div data-hook-stale className="flex items-center gap-3 rounded-[10px] border border-coach-line px-3 py-2">
              <span className="text-[14px] text-coach-warn">The video changed since this report, so the numbers above may be out of date.</span>
              <button
                type="button"
                data-hook-stale-again
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => measureAgain()}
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
              onClick={() => measureAgain()}
              className="rounded bg-sys-blue px-2 py-1 text-[13px] font-medium text-white hover:bg-sys-blue/90"
            >
              Measure again
            </button>
          )}

          <p className="text-[13px] text-coach-mute">
            Numbers are rules of thumb, not official {tiktok ? "TikTok" : "Instagram"} targets, and no score can predict views.
          </p>
        </div>
      )}
    </div>
  );
}

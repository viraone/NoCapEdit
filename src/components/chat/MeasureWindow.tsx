"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useCoach } from "@/lib/coach/coachStore";
import { useEditor } from "@/store/editorStore";
import { isTikTok } from "@/lib/coach/audience";
import { aiName } from "@/lib/chat/chatBridge";
import { waitClock } from "@/lib/coach/hookWaiting";
import { hookSummary } from "@/lib/coach/hookSummary";
import { measureSteps, passLine, stepAt } from "@/lib/coach/measureSteps";
import { measureAgain, useMeasureWindow } from "@/lib/coach/measureWindow";
import { LEVEL_STYLES } from "./HookHero";

function showHookReport() {
  setTimeout(() => {
    document.querySelector<HTMLElement>('[data-coach-stage="improve"]')?.click();
    setTimeout(() => {
      document.querySelector<HTMLElement>('[data-coach-tab="hook"]')?.click();
      setTimeout(
        () => document.querySelector('[data-hook-report]')?.scrollIntoView({ block: "start", behavior: "smooth" }),
        50,
      );
    }, 50);
  }, 50);
}

export function MeasureWindow() {
  const open = useMeasureWindow((s) => s.open);
  const hide = useMeasureWindow((s) => s.hide);
  const status = useCoach((s) => s.status);
  // Closing the coach closes this too, so it never pops back up later.
  useEffect(() => () => hide(), [hide]);

  const title =
    status === "measuring" || status === "asking"
      ? "Measuring again"
      : status === "error"
        ? "Could not finish measuring"
        : "Measured again";

  return (
    <Modal open={open} onClose={hide} title={title} width="max-w-xl">
      <MeasureBody />
    </Modal>
  );
}

function MeasureBody() {
  const status = useCoach((s) => s.status);
  const watchStep = useCoach((s) => s.watchStep);
  const startedAt = useCoach((s) => s.startedAt);
  const verdict = useCoach((s) => s.verdict);
  const ai = useCoach((s) => s.ai);
  const aiBy = useCoach((s) => s.aiBy);
  const aiNote = useCoach((s) => s.aiNote);
  const error = useCoach((s) => s.error);
  const hide = useMeasureWindow((s) => s.hide);
  const before = useMeasureWindow((s) => s.before);

  const project = useEditor((s) => s.project);
  const tiktok = isTikTok(project);
  const at = stepAt({ status, watchStep, tiktok });

  const [reach, setReach] = useState({ run: startedAt, at });
  if (reach.run !== startedAt) {
    setReach({ run: startedAt, at });
  } else if (at > reach.at) {
    setReach({ run: startedAt, at });
  }
  const reached = reach.run !== startedAt ? at : Math.max(reach.at, at);

  const running = status === "measuring" || status === "asking";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);
  const clock = waitClock(Math.max(0, now - startedAt));

  const rows = measureSteps({ tiktok, reached, ai: aiName(), hasAi: ai !== null });

  return (
    <div data-measure-window className="space-y-4 text-[15px]">
      <div className="space-y-1.5">
        {rows.map((row) => (
          <div key={row.key} data-measure-step={row.key} data-state={row.state} className="flex items-center gap-2">
            {row.state === "done" && <Check size={16} className="shrink-0 text-coach-good" />}
            {row.state === "now" &&
              (status === "error" ? (
                <X size={16} className="shrink-0" style={{ color: "#ff6b6b" }} />
              ) : (
                <Loader2 size={16} className="shrink-0 animate-spin" />
              ))}
            {row.state === "todo" && <span className="w-[16px] shrink-0 text-center text-coach-mute">·</span>}
            {row.state === "skipped" && <X size={16} className="shrink-0 text-coach-mute" />}

            <span
              className={
                row.state === "done"
                  ? "text-coach-good"
                  : row.state === "now"
                    ? "text-white"
                    : "text-coach-mute"
              }
            >
              {row.label}
            </span>

            {row.state === "now" && status !== "error" && (
              <span className="ml-auto tabular-nums text-coach-mute">{clock}</span>
            )}
          </div>
        ))}
      </div>

      {running && <div className="text-coach-mute">You can close this window. The measuring carries on.</div>}

      {status === "error" && (
        <>
          <div style={{ color: "#ff6b6b" }}>{error === "" ? "Something went wrong." : error}</div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => measureAgain()}>
              Try again
            </Button>
            <Button variant="ghost" size="sm" onClick={hide}>
              Close
            </Button>
          </div>
        </>
      )}

      {status === "done" && verdict !== null && (
        <>
          <div data-measure-result className="space-y-1.5 border-t border-coach-line pt-4">
            <div className="text-[17px]" style={{ color: LEVEL_STYLES[verdict.level].accent }}>
              {(() => {
                const sum = hookSummary(verdict);
                const base = `${sum.title} · ${sum.passed} of ${sum.total} checks pass`;
                return aiBy !== "" && ai !== null ? `${base} · checked by ${aiBy}` : base;
              })()}
            </div>
            {before !== null && passLine(before.good, before.bad) !== "" && (
              <div className="text-coach-mute">Before: {passLine(before.good, before.bad)}</div>
            )}
            {verdict.bad.map((line, i) => (
              <div key={`bad-${i}`} className="flex items-center gap-2">
                <X size={16} className="shrink-0" style={{ color: "#ff6b6b" }} />
                <span className="text-coach-mute">{line}</span>
              </div>
            ))}
            {verdict.good.map((line, i) => (
              <div key={`good-${i}`} className="flex items-center gap-2">
                <Check size={16} className="shrink-0 text-coach-good" />
                <span className="text-coach-good">{line}</span>
              </div>
            ))}
            {aiNote !== "" && <div className="text-coach-mute">{aiNote}</div>}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="primary"
              size="sm"
              data-measure-report
              onClick={() => {
                hide();
                showHookReport();
              }}
            >
              See the full report
            </Button>
            <Button variant="ghost" size="sm" data-measure-close onClick={hide}>
              Close
            </Button>
          </div>
        </>
      )}

      {((status === "done" && verdict === null) || status === "idle") && (
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" size="sm" onClick={hide}>
            Close
          </Button>
        </div>
      )}
    </div>
  );
}

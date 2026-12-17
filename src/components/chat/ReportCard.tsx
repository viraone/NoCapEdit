"use client";

import { useMemo } from "react";
import { useEditor } from "@/store/editorStore";
import { useCoach } from "@/lib/coach/coachStore";
import { usePromise } from "@/lib/coach/promiseStore";
import { projectRisks, videoLength } from "@/lib/coach/projectInput";
import { coachPrint } from "@/lib/coach/banner";
import { promiseLine } from "@/lib/coach/promiseMatch";
import { reportCard, reportSummary, type GradeKey, type ReportInput } from "@/lib/coach/reportCard";
import { useReadyItems } from "@/components/chat/useReadyItems";

export function ReportCard({ onOpen }: { onOpen?: (key: GradeKey) => void }) {
  const project = useEditor((s) => s.project);

  const projectId = useCoach((s) => s.projectId);
  const status = useCoach((s) => s.status);
  const verdict = useCoach((s) => s.verdict);
  const print = useCoach((s) => s.print);
  const peaks = useCoach((s) => s.peaks);
  const laughs = useCoach((s) => s.laughs);
  const laughter = useCoach((s) => s.laughter);

  const readyItems = useReadyItems();

  const savedPromise = usePromise((s) => (project ? s.byProject[project.id]?.promise : undefined));

  const input = useMemo<ReportInput | null>(() => {
    if (!project) return null;

    // hook
    let hook: ReportInput["hook"] = null;
    if (projectId === project.id && status === "done" && verdict !== null) {
      hook = { level: verdict.level, good: verdict.good, bad: verdict.bad };
    }

    // flow
    let flow: ReportInput["flow"] = null;
    if (projectId === project.id && status === "done") {
      const risks = projectRisks(project, peaks, coachPrint(project) === print ? laughs : null, laughter);
      flow = {
        riskSeconds: risks.reduce((s, r) => s + (r.end - r.start), 0),
        duration: videoLength(project),
        firstWhy: risks[0]?.why ?? null,
      };
    }

    // payoff
    const promise = savedPromise ?? null;
    const found = promise && promise.trim() ? promiseLine(project.cues, promise) !== null : false;
    const payoff: ReportInput["payoff"] = { promise, found };

    // fit
    let fit: ReportInput["fit"] = null;
    if (readyItems !== null) {
      fit = readyItems.map((i) => ({ level: i.level, text: i.text }));
    }

    return { hook, flow, payoff, fit };
  }, [project, projectId, status, verdict, print, peaks, laughs, laughter, savedPromise, readyItems]);

  if (!project || !input) return null;

  const grades = reportCard(input);
  const summary = reportSummary(grades);

  return (
    <div data-report-card className="rounded-xl border border-coach-line p-4">
      <div className="flex justify-between">
        <span className="text-[15px] font-medium text-white">Report card</span>
        <span data-report-summary className="text-[14px] text-coach-mute">{summary}</span>
      </div>
      <div className="grid grid-cols-4 gap-3 mt-2">
        {grades.map((g) => (
          <button
            key={g.key}
            type="button"
            data-report-grade={g.key}
            onClick={() => onOpen?.(g.key)}
            className="rounded-xl bg-white/5 p-3.5 text-center"
          >
            <div className="text-[14px] text-coach-mute">{g.label}</div>
            <div
              className={
                "text-[32px] leading-none font-medium " +
                (g.letter === "A" || g.letter === "B"
                  ? "text-sys-green"
                  : g.letter === "C"
                    ? "text-coach-warn"
                    : g.letter === "D"
                      ? "text-sys-red"
                      : "text-coach-mute")
              }
            >
              {g.letter ?? "–"}
            </div>
            <div data-report-tip className="text-[13px] text-coach-mute line-clamp-2">{g.tip}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

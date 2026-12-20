"use client";

import { useMemo, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { useCoach } from "@/lib/coach/coachStore";
import { projectNumbers, projectRisks } from "@/lib/coach/projectInput";
import { coachPrint } from "@/lib/coach/banner";
import { numberLines } from "@/lib/coach/wholeNumbers";
import { fmtTime } from "@/lib/chat/reelFacts";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { cutRange } from "@/lib/coach/edits";
import { isTikTok } from "@/lib/coach/audience";
import { engine } from "@/lib/playback/engine";
import { useRef, useEffect } from "react";
import { NoReportYet } from "@/components/chat/NoReportYet";

export function VideoReport() {
  const project = useEditor((s) => s.project);
  const status = useCoach((s) => s.status);
  const projectId = useCoach((s) => s.projectId);
  const print = useCoach((s) => s.print);
  const peaks = useCoach((s) => s.peaks);
  const laughs = useCoach((s) => s.laughs);
  const laughter = useCoach((s) => s.laughter);

  const [cutError, setCutError] = useState<string | null>(null);

  const unsubRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      if (unsubRef.current) {
        unsubRef.current();
        unsubRef.current = null;
      }
    };
  }, []);

  const data = useMemo(() => {
    if (!project) return null;
    const numbers = projectNumbers(project, peaks);
    const risks = projectRisks(project, peaks, coachPrint(project) === print ? laughs : null, laughter);
    const lines = numberLines(numbers);
    return { numbers, risks, lines };
  }, [project, peaks, laughs, laughter, print]);

  if (project && (projectId !== project.id || status === "idle")) return <NoReportYet />;

  if (!project || projectId !== project.id || status === "idle" || status === "measuring") {
    return (
      <div data-video-report className="mt-3 rounded-xl border border-sys-gray4 bg-sys-gray5 p-4">
        <p className="text-[13px] text-label-3">Measuring...</p>
      </div>
    );
  }

  if (!data) return null;

  const { numbers, risks, lines } = data;

  const handlePlay = (start: number, end: number) => {
    if (unsubRef.current) {
      unsubRef.current();
      unsubRef.current = null;
    }

    const seekStart = Math.max(0, start - 1);

    if (useEditor.getState().isPlaying) {
      engine.pause();
    }

    useEditor.getState().seek(seekStart);
    engine.play();

    unsubRef.current = useEditor.subscribe((state) => {
      const { currentTime, isPlaying } = state;

      if (!isPlaying) {
        if (unsubRef.current) {
          unsubRef.current();
          unsubRef.current = null;
        }
        return;
      }

      if (currentTime < seekStart - 0.2 || currentTime > end + 1.5) {
        if (unsubRef.current) {
          unsubRef.current();
          unsubRef.current = null;
        }
        return;
      }

      if (currentTime >= end + 1 - 0.05) {
        if (unsubRef.current) {
          unsubRef.current();
          unsubRef.current = null;
        }
        engine.pause();
        useEditor.getState().seek(end + 1 - 0.02);
      }
    });
  };

  const handleCut = (risk: { cutFrom: number; cutTo: number }) => {
    if (activeMoment() !== null) {
      setCutError("Close the open moment first.");
      return;
    }
    const s = useEditor.getState();
    if (!s.project) return;
    
    const testProject = structuredClone(s.project);
    const canCut = cutRange(testProject, risk.cutFrom, risk.cutTo);
    
    if (!canCut) {
      setCutError("That part could not be cut cleanly. Cut it on the timeline instead.");
      return;
    }

    s.update((draft) => {
      cutRange(draft, risk.cutFrom, risk.cutTo);
    });
    s.seek(risk.cutFrom);
    setCutError(null);
  };

  return (
    <div data-video-report className="mt-3 rounded-xl border border-sys-gray4 bg-sys-gray5 p-4">
      <p className="text-[18px] font-medium text-white">Whole video</p>
      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
        {lines.map((line) => (
          <div key={line.label} data-video-line={line.label} className="flex justify-between text-[14px]">
            <span className="text-label-3">{line.label}</span>
            <span className="font-medium text-white">{line.value}</span>
          </div>
        ))}
      </div>

      {numbers.hidden.length > 0 && (
        <div className="mt-2 space-y-1">
          {numbers.hidden.map((h, i) => (
            <div key={i} data-video-hidden className="flex items-start gap-1 text-[13px] text-label-3">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-sys-red" />
              <span>{h}</span>
            </div>
          ))}
        </div>
      )}

      {numbers.quiet.length > 0 && (
        <div className="mt-2 space-y-1">
          {numbers.quiet.map((q, i) => (
            <div key={i} className="text-[13px] text-label-3">
              Quiet {fmtTime(q.start)} to {fmtTime(q.end)}
            </div>
          ))}
        </div>
      )}

      <p className="mt-4 text-[16px] font-medium text-white">Where people may swipe</p>
      {risks.length > 0 && numbers.length > 0 && (
        <div data-swipe-strip className="mt-3">
          <div className="relative h-3 w-full overflow-hidden rounded-full bg-white/10">
            {risks.map((risk, i) => {
              const left = Math.max(0, Math.min(100, (risk.start / numbers.length) * 100));
              const width = Math.max(1.5, Math.min(100 - left, ((risk.end - risk.start) / numbers.length) * 100));
              return (
                <span
                  key={i}
                  data-swipe-mark
                  title={`${fmtTime(risk.start)} to ${fmtTime(risk.end)}`}
                  className="absolute top-0 h-full rounded-full bg-sys-red"
                  style={{ left: `${left}%`, width: `${width}%` }}
                />
              );
            })}
          </div>
          <div className="mt-1 flex justify-between text-[13px] text-label-3">
            <span>0:00</span>
            <span>{fmtTime(numbers.length)}</span>
          </div>
        </div>
      )}
      {!numbers.soundMeasured && (
        <p className="mt-1 text-[13px] text-label-3">
          The sound of this video could not be measured, so quiet spots were not checked.
        </p>
      )}
      {risks.length === 0 ? (
        <p className="mt-1 text-[13px] text-label-3">
          {numbers.soundMeasured ? "Nothing stands out." : "Nothing stands out in the pictures and captions."}
        </p>
      ) : (
        <div className="mt-1 space-y-2">
          {risks.map((risk, i) => {
            const seconds = (risk.cutTo - risk.cutFrom).toFixed(1);
            return (
              <div key={i} data-risk-row className="flex items-start gap-3 py-2">
                <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-sys-red" />
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] text-label-3">
                    {fmtTime(risk.start)} to {fmtTime(risk.end)}
                  </p>
                  <p className="text-[14px] text-white">{risk.why}</p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      data-risk-play
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handlePlay(risk.start, risk.end)}
                      className="rounded-lg bg-sys-gray4 px-3.5 py-2.5 text-[14px] font-medium text-white hover:bg-sys-gray4/80"
                    >
                      Play it
                    </button>
                    <button
                      type="button"
                      data-risk-cut
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleCut(risk)}
                      className="rounded-lg bg-sys-blue px-3.5 py-2.5 text-[14px] font-medium text-white hover:bg-sys-blue/90"
                    >
                      Cut {seconds} s
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {cutError && (
        <p data-video-error className="mt-2 text-[13px] text-sys-red">
          {cutError}
        </p>
      )}

      <p className="mt-3 text-[13px] text-label-3">
        {isTikTok(project)
          ? "These are guesses from sound, captions and still pictures, not TikTok data. Cut is one step: Undo is under the video."
          : "These are guesses from sound, captions and still pictures, not Instagram data. Cut is one step: Undo is under the video."}
      </p>
    </div>
  );
}

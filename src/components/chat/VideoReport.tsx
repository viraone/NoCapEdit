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

  if (!project || projectId !== project.id || status === "idle" || status === "measuring") {
    return (
      <div data-video-report className="mt-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2">
        <p className="text-[12px] text-label-3">Measuring...</p>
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
    <div data-video-report className="mt-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-2">
      <p className="text-[12px] font-semibold text-white">Whole video</p>
      <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-1">
        {lines.map((line) => (
          <div key={line.label} data-video-line={line.label} className="flex justify-between text-[11px]">
            <span className="text-label-3">{line.label}</span>
            <span className="font-medium text-white">{line.value}</span>
          </div>
        ))}
      </div>

      {numbers.hidden.length > 0 && (
        <div className="mt-2 space-y-1">
          {numbers.hidden.map((h, i) => (
            <div key={i} data-video-hidden className="flex items-start gap-1 text-[11px] text-label-3">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-sys-red" />
              <span>{h}</span>
            </div>
          ))}
        </div>
      )}

      {numbers.quiet.length > 0 && (
        <div className="mt-2 space-y-1">
          {numbers.quiet.map((q, i) => (
            <div key={i} className="text-[11px] text-label-3">
              Quiet {fmtTime(q.start)} to {fmtTime(q.end)}
            </div>
          ))}
        </div>
      )}

      <p className="mt-3 text-[12px] font-semibold text-white">Where people may swipe</p>
      {!numbers.soundMeasured && (
        <p className="mt-1 text-[11px] text-label-3">
          The sound of this video could not be measured, so quiet spots were not checked.
        </p>
      )}
      {risks.length === 0 ? (
        <p className="mt-1 text-[11px] text-label-3">
          {numbers.soundMeasured ? "Nothing stands out." : "Nothing stands out in the pictures and captions."}
        </p>
      ) : (
        <div className="mt-1 space-y-2">
          {risks.map((risk, i) => {
            const seconds = (risk.cutTo - risk.cutFrom).toFixed(1);
            return (
              <div key={i} data-risk-row className="flex items-start gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-sys-red" />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] text-label-3">
                    {fmtTime(risk.start)} to {fmtTime(risk.end)}
                  </p>
                  <p className="text-[11px] text-white">{risk.why}</p>
                  <div className="mt-1 flex gap-2">
                    <button
                      type="button"
                      data-risk-play
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handlePlay(risk.start, risk.end)}
                      className="rounded bg-sys-gray4 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-sys-gray4/80"
                    >
                      Play it
                    </button>
                    <button
                      type="button"
                      data-risk-cut
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleCut(risk)}
                      className="rounded bg-sys-blue px-2 py-0.5 text-[11px] font-medium text-white hover:bg-sys-blue/90"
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
        <p data-video-error className="mt-2 text-[11px] text-sys-red">
          {cutError}
        </p>
      )}

      <p className="mt-3 text-[10px] text-label-3">
        {isTikTok(project)
          ? "These are guesses from sound, captions and still pictures, not TikTok data. Cut is one step: Undo is under the video."
          : "These are guesses from sound, captions and still pictures, not Instagram data. Cut is one step: Undo is under the video."}
      </p>
    </div>
  );
}

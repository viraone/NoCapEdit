"use client";

import { useMemo } from "react";
import { useEditor } from "@/store/editorStore";
import { useCoach } from "@/lib/coach/coachStore";
import { useCover } from "@/lib/coach/coverStore";
import { projectNumbers, videoLength } from "@/lib/coach/projectInput";
import { coachPrint } from "@/lib/coach/banner";
import { getFormat } from "@/lib/models/formats";
import { bakedMusicName } from "@/lib/phone/bakedMusic";
import { readyCheck, readySummary } from "@/lib/coach/readyCheck";
import { isTikTok } from "@/lib/coach/audience";
import { TikTokReminders } from "./TikTokReminders";

export function ReadyCheck() {
  const project = useEditor((s) => s.project);
  const coachProjectId = useCoach((s) => s.projectId);
  const coachPeaks = useCoach((s) => s.peaks);

  const coverProjectId = useCover((s) => s.projectId);
  const coverStatus = useCover((s) => s.status);
  const coverPrint = useCover((s) => s.print);
  const coverWatermarks = useCover((s) => s.watermarks);
  const coverAiNote = useCover((s) => s.aiNote);

  const peaks = useMemo(() => {
    if (project && coachProjectId === project.id) {
      return coachPeaks;
    }
    return {};
  }, [project, coachProjectId, coachPeaks]);

  const data = useMemo(() => {
    if (!project) return null;

    const tiktok = isTikTok(project);
    const numbers = projectNumbers(tiktok ? { ...project, formatId: "tiktok", safeZone: "tiktok" } : project, peaks);
    const duration = videoLength(project);
    const fmt = getFormat(project.formatId);
    const music = bakedMusicName(project, true);

    let watermarks: string | null = null;
    if (
      coverProjectId === project.id &&
      coverStatus === "done" &&
      coverPrint === coachPrint(project)
    ) {
      watermarks = coverWatermarks;
    }

    const items = readyCheck({
      duration,
      width: fmt.width,
      height: fmt.height,
      music,
      captionPercent: numbers.captionPercent,
      hidden: numbers.hidden,
      watermarks,
      tiktok,
    });

    return { items, watermarks };
  }, [project, peaks, coverProjectId, coverStatus, coverPrint, coverWatermarks]);

  if (!project) return null;
  if (!data) return null;

  const { items, watermarks } = data;
  const summary = readySummary(items);

  const isCoverBusy =
    coverProjectId === project.id &&
    (coverStatus === "grabbing" || coverStatus === "asking");

  const showNote =
    coverProjectId === project.id &&
    coverStatus === "done" &&
    coverPrint === coachPrint(project) &&
    coverAiNote !== null;

  const handleRunCover = () => {
    useCover.getState().run();
  };

  return (
    <div data-ready-check className="mt-3 rounded-xl border border-sys-gray4 bg-sys-gray5 p-4">
      <TikTokReminders defaultOpen />
      <p data-ready-summary className="text-[16px] font-medium text-white">
        {summary}
      </p>

      <div className="mt-2 space-y-2">
        {items.map((item) => (
          <div
            key={item.id}
            data-ready-item={item.id}
            data-ready-level={item.level}
            className="flex items-start gap-3 py-2.5 border-b border-coach-line"
          >
            <span className="mt-0.5 shrink-0 text-[16px] leading-none">
              {item.level === "ok" && <span className="text-sys-green">✓</span>}
              {item.level === "look" && <span className="text-sys-amber">●</span>}
              {item.level === "warn" && <span className="text-sys-red">!</span>}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-medium text-white">{item.label}</p>
              <p className="text-[14px] leading-snug text-label-3">{item.text}</p>
            </div>
          </div>
        ))}
      </div>

      {watermarks === null && (
        <div className="mt-3">
          <button
            type="button"
            data-ready-watermarks
            onClick={handleRunCover}
            disabled={isCoverBusy}
            className="rounded-lg bg-sys-blue px-4 py-2.5 text-[14px] font-medium text-white hover:bg-sys-blue/90 disabled:opacity-50"
          >
            {isCoverBusy ? "Looking..." : "Look for watermarks"}
          </button>
        </div>
      )}

      {showNote && (
        <p data-ready-note className="mt-2 text-[13px] text-label-3">
          {coverAiNote} Watermarks were not checked.
        </p>
      )}
    </div>
  );
}

"use client";

import { useMemo } from "react";
import { useEditor } from "@/store/editorStore";
import { useCoach } from "@/lib/coach/coachStore";
import { useCover } from "@/lib/coach/coverStore";
import { projectNumbers, videoLength } from "@/lib/coach/projectInput";
import { coachPrint } from "@/lib/coach/banner";
import { getFormat } from "@/lib/models/formats";
import { bakedMusicName } from "@/lib/phone/bakedMusic";
import { readyCheck, type ReadyItem } from "@/lib/coach/readyCheck";
import { isTikTok } from "@/lib/coach/audience";

export function useReadyItems(): ReadyItem[] | null {
  const project = useEditor((s) => s.project);
  const coachProjectId = useCoach((s) => s.projectId);
  const coachPeaks = useCoach((s) => s.peaks);
  const coverProjectId = useCover((s) => s.projectId);
  const coverStatus = useCover((s) => s.status);
  const coverPrint = useCover((s) => s.print);
  const coverWatermarks = useCover((s) => s.watermarks);

  return useMemo(() => {
    if (!project) return null;
    const tiktok = isTikTok(project);
    const numbers = projectNumbers(tiktok ? { ...project, formatId: "tiktok", safeZone: "tiktok" } : project, coachProjectId === project.id ? coachPeaks : {});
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

    return items;
  }, [project, coachProjectId, coachPeaks, coverProjectId, coverStatus, coverPrint, coverWatermarks]);
}

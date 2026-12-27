"use client";

import { useEffect, useMemo } from "react";
import { create } from "zustand";
import { useEditor } from "@/store/editorStore";
import { useCoach } from "@/lib/coach/coachStore";
import { useCover } from "@/lib/coach/coverStore";
import { projectNumbers, videoLength } from "@/lib/coach/projectInput";
import { coachPrint } from "@/lib/coach/banner";
import { getFormat } from "@/lib/models/formats";
import { bakedMusicName } from "@/lib/phone/bakedMusic";
import { readyCheck, type ReadyItem } from "@/lib/coach/readyCheck";
import { isTikTok } from "@/lib/coach/audience";
import { clipsSignature, readMemory } from "@/lib/edit/reelSubtitles";
import { checkReelSubtitles } from "@/lib/edit/checkReelSubtitles";

const useSubtitleScanBus = create<{ n: number; bump: () => void }>((set) => ({
  n: 0,
  bump: () => set((s) => ({ n: s.n + 1 })),
}));

export function useReadyItems(): ReadyItem[] | null {
  const project = useEditor((s) => s.project);
  const coachProjectId = useCoach((s) => s.projectId);
  const coachPeaks = useCoach((s) => s.peaks);
  const coverProjectId = useCover((s) => s.projectId);
  const coverStatus = useCover((s) => s.status);
  const coverPrint = useCover((s) => s.print);
  const coverWatermarks = useCover((s) => s.watermarks);
  const scanTick = useSubtitleScanBus((s) => s.n);

  const sig = project ? clipsSignature(project.clips) : "";

  useEffect(() => {
    if (!project || project.clips.length === 0) return;
    const needsScan = project.cues.length === 0 || !project.captions.visible;
    if (!needsScan) return;
    const mem = readMemory(project.id, sig);
    if (mem.found !== null || mem.choice !== null) return;
    const ac = new AbortController();
    void checkReelSubtitles(project, { signal: ac.signal })
      .then(() => {
        if (!ac.signal.aborted) useSubtitleScanBus.getState().bump();
      })
      .catch(() => {});
    return () => ac.abort();
  }, [project, sig]);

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

    const burnedCaptions =
      project.clips.length > 0 && (project.cues.length === 0 || !project.captions.visible) && scanTick >= 0
        ? readMemory(project.id, sig).found === "yes"
        : false;

    const items = readyCheck({
      duration,
      width: fmt.width,
      height: fmt.height,
      music,
      captionPercent: numbers.captionPercent,
      hidden: numbers.hidden,
      watermarks,
      tiktok,
      burnedCaptions,
    });

    return items;
  }, [project, coachProjectId, coachPeaks, coverProjectId, coverStatus, coverPrint, coverWatermarks, scanTick, sig]);
}

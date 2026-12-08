"use client";
import { useMemo } from "react";
import type { VideoProject } from "@/lib/models/project";
import { useCoach } from "@/lib/coach/coachStore";
import { projectRisks } from "@/lib/coach/projectInput";
import { coachPrint } from "@/lib/coach/banner";

export interface SwipeRisk {
  start: number;
  end: number;
  why: string;
}

export function useSwipeRisks(project: VideoProject | null): SwipeRisk[] {
  const coachProjectId = useCoach((s) => s.projectId);
  const coachStatus = useCoach((s) => s.status);
  const coachStorePrint = useCoach((s) => s.print);
  const peaks = useCoach((s) => s.peaks);
  const laughs = useCoach((s) => s.laughs);
  const laughter = useCoach((s) => s.laughter);

  return useMemo(() => {
    if (!project || coachProjectId !== project.id || coachStatus === "idle" || coachStatus === "measuring") {
      return [];
    }
    const laughStarts = coachPrint(project) === coachStorePrint ? laughs : null;
    return projectRisks(project, peaks, laughStarts, laughter);
  }, [project, coachProjectId, coachStatus, coachStorePrint, peaks, laughs, laughter]);
}


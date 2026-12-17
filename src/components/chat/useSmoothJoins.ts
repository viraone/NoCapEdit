"use client";

import { useEffect, useMemo, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { sourceWords } from "@/lib/coach/pickMemory";
import { layoutClips } from "@/lib/models/timeline";
import { getPeaks } from "@/lib/storage/db";
import { findRoughJoins, type JoinPiece, type JoinCue, type JoinReport, type PeakLike } from "@/lib/coach/roughJoins";
import { applySmooth } from "@/lib/coach/smoothJoins";
import { checkJoinPictures } from "@/lib/coach/checkJoinPictures";
import { CROSSFADE } from "@/lib/coach/pictureProbe";
import type { VideoProject } from "@/lib/models/project";

export type JoinsRow = {
  state: "cut" | "done";
  text: string;
  details: string[];
  button: string;
  apply: () => void;
  jump: () => void;
};

function mmss(t: number): string {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function useSmoothJoins(): JoinsRow | null {
  const project = useEditor((s) => s.project);
  const assetUrls = useEditor((s) => s.assetUrls);
  const src = project ? sourceWords(project) : null;
  const assetId = src?.assetId ?? project?.clips[0]?.assetId;

  const [peaks, setPeaks] = useState<PeakLike | null>(null);
  useEffect(() => {
    if (!assetId) return;
    let alive = true;
    getPeaks(assetId)
      .then((rec) => {
        if (!alive) return;
        setPeaks(rec ? { peaks: rec.peaks, perSecond: rec.perSecond } : null);
      })
      .catch(() => {
        if (alive) setPeaks(null);
      });
    return () => {
      alive = false;
    };
  }, [assetId]);

  const pieces: JoinPiece[] = useMemo(() => {
    if (!project) return [];
    return layoutClips(project.clips).map((l) => ({
      id: l.clip.id,
      assetId: l.clip.assetId,
      start: l.start,
      end: l.end,
      inPoint: l.clip.inPoint,
      outPoint: l.clip.outPoint,
      speed: l.clip.speed ?? 1,
    }));
  }, [project]);

  const cues: JoinCue[] = useMemo(() => {
    if (!project) return [];
    return project.cues.map((c) => ({ id: c.id, start: c.start, end: c.end, text: c.text }));
  }, [project]);

  const baseReports: JoinReport[] = useMemo(() => {
    return findRoughJoins(assetId ?? "", pieces, peaks, cues);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, peaks]);

  const [checked, setChecked] = useState<{ project: VideoProject; reports: JoinReport[] } | null>(null);
  const reports = useMemo(() => (checked && checked.project === project ? checked.reports : []), [checked, project]);

  useEffect(() => {
    if (!project) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      checkJoinPictures(project, assetUrls, baseReports, controller.signal).then((out) => {
        if (!controller.signal.aborted) setChecked({ project, reports: out });
      });
    }, 600);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [project, baseReports, assetUrls]);

  const [done, setDone] = useState<number | null>(null);

  if (done !== null) {
    return {
      state: "done",
      text: `Smoothed ${done} thing${done === 1 ? "" : "s"} at the joins.`,
      details: [],
      button: "",
      apply: () => {},
      jump: () => {},
    };
  }

  if (reports.length === 0) return null;

  const n = reports.length;
  const kinds = new Set<string>();
  for (const r of reports) {
    for (const i of r.issues) {
      kinds.add(i.kind);
    }
  }

  const parts: string[] = [];
  if (kinds.has("tight-start")) parts.push("the voice starts right on the cut");
  if (kinds.has("tight-end")) parts.push("a word is cut off at the end");
  if (kinds.has("tiny-captions")) parts.push("the captions are chopped into tiny pieces");
  if (kinds.has("picture-jump")) parts.push("the picture jumps between two shots");

  let partsStr = "";
  if (parts.length === 1) {
    partsStr = parts[0];
  } else if (parts.length === 2) {
    partsStr = `${parts[0]} and ${parts[1]}`;
  } else if (parts.length > 2) {
    partsStr = `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  }

  const text = `Smooth ${n} join${n === 1 ? "" : "s"}: ${partsStr}`;
  const button = `Fix ${n} join${n === 1 ? "" : "s"}`;

  const details: string[] = [];
  for (const r of reports) {
    for (const issue of r.issues) {
      if (issue.kind === "tight-start") {
        details.push(`At ${mmss(r.at)}: start ${issue.early.toFixed(2)} s earlier so the first word has room`);
      } else if (issue.kind === "tight-end") {
        details.push(`At ${mmss(r.at)}: keep ${issue.later.toFixed(2)} s more after the last word`);
      } else if (issue.kind === "tiny-captions") {
        const count = issue.groups.reduce((acc, g) => acc + g.length, 0);
        const groups = issue.groups.length;
        details.push(`Near ${mmss(r.at)}: join ${count} tiny captions into ${groups} line${groups === 1 ? "" : "s"}`);
      } else if (issue.kind === "picture-jump") {
        details.push(`At ${mmss(r.at)}: add a quick ${CROSSFADE.toFixed(1)} s crossfade to soften the picture jump`);
      }
    }
  }

  const apply = () => {
    let n = 0;
    useEditor.getState().update((draft) => {
      n = applySmooth(draft, reports);
    });
    setDone(n);
  };

  const jump = () => {
    useEditor.getState().seek(Math.max(0, reports[0].at - 2));
  };

  return {
    state: "cut",
    text,
    details,
    button,
    apply,
    jump,
  };
}

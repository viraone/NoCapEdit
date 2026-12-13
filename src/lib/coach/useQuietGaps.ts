"use client";

import { useEffect, useMemo, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { getPeaks, type PeaksRecord } from "@/lib/storage/db";
import { layoutClips, locateFrame, toSourceTime } from "@/lib/models/timeline";
import { quietGaps } from "@/lib/coach/quietGaps";

export function useQuietGaps(from: number, to: number): { start: number; end: number }[] {
  const project = useEditor((s) => s.project);
  const clips = project?.clips;
  const layouts = useMemo(() => (clips ? layoutClips(clips) : []), [clips]);

  const assetKey = useMemo(() => {
    const ids = new Set<string>();
    for (const l of layouts) if (l.end > from && l.start < to && l.clip.hasAudio) ids.add(l.clip.assetId);
    return Array.from(ids).sort().join("|");
  }, [layouts, from, to]);

  const [peaks, setPeaks] = useState<Record<string, PeaksRecord | undefined>>({});
  useEffect(() => {
    const ids = assetKey ? assetKey.split("|") : [];
    let alive = true;
    Promise.all(ids.map((id) => getPeaks(id).catch(() => undefined))).then((records) => {
      if (!alive) return;
      setPeaks(Object.fromEntries(ids.map((id, i) => [id, records[i]])));
    });
    return () => { alive = false; };
  }, [assetKey]);

  return useMemo(() => {
    if (to <= from) return [];
    const count = Math.max(0, Math.round((to - from) * 50));
    const levels: number[] = [];
    for (let i = 0; i < count; i++) {
      const t = from + i / 50;
      const loc = locateFrame(layouts, t);
      const p = loc ? peaks[loc.primary.clip.assetId] : undefined;
      const idx = p ? Math.floor(toSourceTime(loc!.primary, t) * p.perSecond) : -1;
      const v = p && idx >= 0 && idx < p.peaks.length ? p.peaks[idx] : 0;
      levels.push(v);
    }
    return quietGaps(levels, 50, from);
  }, [layouts, peaks, from, to]);
}

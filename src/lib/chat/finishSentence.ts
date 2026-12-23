import type { Clip, VideoProject, CaptionCue, WordTiming } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";

export interface MendTarget {
  assetId: string;
  side: "start" | "end";
  source: number;
}

export function mendTargets(project: VideoProject, at: number): MendTarget[] | { refused: string } {
  const layouts = layoutClips(project.clips);
  if (layouts.length === 0) {
    return { refused: "There is no video to mend." };
  }

  const boundaries: number[] = [0];
  for (const layout of layouts) {
    boundaries.push(layout.end);
  }

  let nearestBoundary = boundaries[0];
  let minDiff = Math.abs(at - boundaries[0]);
  for (let i = 1; i < boundaries.length; i++) {
    const diff = Math.abs(at - boundaries[i]);
    if (diff < minDiff) {
      minDiff = diff;
      nearestBoundary = boundaries[i];
    }
  }

  if (minDiff > 3) {
    return { refused: "No cut is near that time." };
  }

  if (nearestBoundary === 0) {
    const firstClip = layouts[0].clip;
    return [
      {
        assetId: firstClip.assetId,
        side: "start",
        source: firstClip.inPoint,
      },
    ];
  }

  const lastLayout = layouts[layouts.length - 1];
  if (nearestBoundary === lastLayout.end) {
    const lastClip = lastLayout.clip;
    return [
      {
        assetId: lastClip.assetId,
        side: "end",
        source: lastClip.outPoint,
      },
    ];
  }

  const innerJoins: { index: number; time: number; diff: number }[] = [];
  for (let i = 0; i < layouts.length - 1; i++) {
    const time = layouts[i].end;
    const diff = Math.abs(at - time);
    if (time === nearestBoundary || diff <= 2) {
      innerJoins.push({ index: i, time, diff });
    }
  }

  innerJoins.sort((a, b) => a.diff - b.diff);

  const targets: MendTarget[] = [];
  for (const join of innerJoins) {
    const leftClip = layouts[join.index].clip;
    const rightClip = layouts[join.index + 1].clip;
    targets.push({
      assetId: leftClip.assetId,
      side: "end",
      source: leftClip.outPoint,
    });
    targets.push({
      assetId: rightClip.assetId,
      side: "start",
      source: rightClip.inPoint,
    });
  }

  return targets;
}

export function listenWindows(project: VideoProject, targets: MendTarget[], pad = 10): Clip[] {
  const windows: Clip[] = [];
  let index = 0;

  for (const target of targets) {
    const clip = project.clips.find((c) => {
      if (c.assetId !== target.assetId) return false;
      const edge = target.side === "start" ? c.inPoint : c.outPoint;
      return Math.abs(edge - target.source) <= 0.3;
    });

    if (!clip) continue;

    const source = target.source;
    const newClip = structuredClone(clip);
    newClip.id = `listen_${index}`;
    newClip.inPoint = Math.max(0, source - pad);
    newClip.outPoint = Math.min(clip.duration, source + pad);
    newClip.speed = 1;
    newClip.transition = { type: "none", duration: 0 };
    
    windows.push(newClip);
    index++;
  }

  // Merge overlapping or touching windows of the same asset
  const merged: Clip[] = [];
  // Sort by assetId then inPoint to make merging easier
  windows.sort((a, b) => {
    if (a.assetId !== b.assetId) return a.assetId.localeCompare(b.assetId);
    return a.inPoint - b.inPoint;
  });

  for (const w of windows) {
    const last = merged[merged.length - 1];
    if (last && last.assetId === w.assetId && w.inPoint <= last.outPoint) {
      // Overlap or touch
      last.outPoint = Math.max(last.outPoint, w.outPoint);
    } else {
      merged.push(w);
    }
  }

  return merged;
}

export function wordsToSource(windows: Clip[], cues: CaptionCue[]): { assetId: string; words: WordTiming[] }[] {
  const layouts = layoutClips(windows);
  const result: { assetId: string; words: WordTiming[] }[] = [];
  const byAsset: Record<string, WordTiming[]> = {};

  for (const cue of cues) {
    if (!cue.words) continue;
    for (const word of cue.words) {
      const mid = (word.start + word.end) / 2;
      let layout = layouts.find((l) => l.start <= mid && mid < l.end);
      
      // Handle edge case where mid might be exactly at the end of the last layout or floating point issues
      if (!layout && layouts.length > 0) {
         const last = layouts[layouts.length - 1];
         if (Math.abs(mid - last.end) < 1e-9) {
             layout = last;
         }
      }

      if (!layout) continue;

      const sourceStart = layout.clip.inPoint + (word.start - layout.start);
      const sourceEnd = layout.clip.inPoint + (word.end - layout.start);
      
      const newWord: WordTiming = {
        text: word.text,
        start: sourceStart,
        end: sourceEnd,
      };

      const assetId = layout.clip.assetId;
      if (!byAsset[assetId]) {
        byAsset[assetId] = [];
      }
      byAsset[assetId].push(newWord);
    }
  }

  for (const assetId in byAsset) {
    const words = byAsset[assetId];
    words.sort((a, b) => a.start - b.start);
    result.push({ assetId, words });
  }

  return result;
}

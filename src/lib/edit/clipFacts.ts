import { layoutClips, findLayout } from "@/lib/models/timeline";
import type { VideoProject } from "@/lib/models/project";

export interface ClipCaptionPiece {
  id: string;
  text: string;
  start: number;
  end: number;
  cutAtStart: boolean;
  cutAtEnd: boolean;
}

export interface ClipFacts {
  clipId: string;
  name: string;
  index: number;
  count: number;
  start: number;
  end: number;
  duration: number;
  sourceStart: number;
  sourceEnd: number;
  sourceLength: number;
  speed: number;
  fadeIn: number;
  fadeOut: number;
  transitionType: string;
  soundSource: "own" | "cleaned" | "none";
  captions: ClipCaptionPiece[];
}

export function clipFacts(project: Pick<VideoProject, "clips" | "cues">, clipId: string): ClipFacts | null {
  const layouts = layoutClips(project.clips);
  const layout = findLayout(layouts, clipId);
  if (!layout) return null;
  const clip = layout.clip;
  const count = layouts.length;

  let soundSource: "own" | "cleaned" | "none";
  if (clip.audioAssetId) {
    soundSource = "cleaned";
  } else if (clip.hasAudio && !clip.still) {
    soundSource = "own";
  } else {
    soundSource = "none";
  }

  const captions: ClipCaptionPiece[] = project.cues
    .filter((cue) => cue.end > layout.start && cue.start < layout.end)
    .map((cue) => ({
      id: cue.id,
      text: cue.text,
      start: cue.start,
      end: cue.end,
      cutAtStart: cue.start < layout.start,
      cutAtEnd: cue.end > layout.end,
    }));

  return {
    clipId: clip.id,
    name: clip.name,
    index: layout.index,
    count,
    start: layout.start,
    end: layout.end,
    duration: layout.duration,
    sourceStart: clip.inPoint,
    sourceEnd: clip.outPoint,
    sourceLength: clip.duration,
    speed: clip.speed,
    fadeIn: layout.transitionIn,
    fadeOut: layout.transitionOut,
    transitionType: layout.index < count - 1 ? clip.transition.type : "none",
    soundSource,
    captions,
  };
}

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00.00";
  const total = Math.floor(seconds * 100) / 100;
  const mins = Math.floor(total / 60);
  const secs = total - mins * 60;
  const secStr = secs.toFixed(2).padStart(5, "0");
  return `${mins}:${secStr}`;
}

export function copyText(f: ClipFacts): string {
  const timeline = `${formatClock(f.start)}–${formatClock(f.end)}`;
  const dur = `${f.duration.toFixed(2)} s`;
  const source = `${formatClock(f.sourceStart)}–${formatClock(f.sourceEnd)}`;
  const capPart = f.captions.length
    ? `captions: ${f.captions.map((c) => `"${c.text}"`).join(" | ")}`
    : "captions: none";
  return `Clip ${f.index + 1} of ${f.count} "${f.name}" · timeline ${timeline} (${dur}) · source ${source} · ${capPart}`;
}

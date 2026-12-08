import { layoutClips } from "@/lib/models/timeline";
import { timelinePieces } from "@/lib/chat/timelineModel";
import { timelineLoudness, type PeakData } from "@/lib/coach/timelineLoudness";
import type { HookInput } from "@/lib/coach/hookMeasures";
import type { VideoProject } from "@/lib/models/project";
import { videoNumbers, type VideoNumbers } from "@/lib/coach/wholeNumbers";
import { swipeRisks, type Risk } from "@/lib/coach/swipeRisk";
import { getFormat } from "@/lib/models/formats";
import { laughterOnTimeline } from "@/lib/coach/nearLaugh";
import { isTikTok } from "@/lib/coach/audience";
import { textOutsideBox } from "@/lib/coach/safeBox";

export function videoLength(project: VideoProject): number {
  const layouts = layoutClips(project.clips);
  return layouts.length ? Math.max(...layouts.map((l) => l.end)) : 0;
}

export function coachInput(
  project: VideoProject,
  peaks: Record<string, PeakData>,
  laughs: number[] | null
): HookInput {
  const duration = videoLength(project);
  const loudness = timelineLoudness(project, peaks, 0.5);
  const pieces = timelinePieces(project).map((p) => ({ start: p.start, end: p.end, still: p.still }));
  const texts = project.overlays
    .filter((o): o is Extract<typeof o, { kind: "text" }> => o.kind === "text")
    .map((o) => ({ start: o.start, end: o.end, text: o.text }));
  const cues = project.cues.map((c) => ({ start: c.start, end: c.end, text: c.text }));

  return {
    duration,
    pieces,
    texts,
    cues,
    loudness,
    step: 0.5,
    laughs,
    faces: null,
  };
}

export function projectNumbers(project: VideoProject, peaks: Record<string, PeakData>): VideoNumbers {
  const duration = videoLength(project);
  const fmt = getFormat(project.formatId);
  const vertical = fmt.height > 1.5 * fmt.width;
  const pieces = timelinePieces(project).map((p) => ({ start: p.start, end: p.end }));
  const cues = project.cues.map((c) => ({ start: c.start, end: c.end, text: c.text }));
  const texts = project.overlays
    .filter((o): o is Extract<typeof o, { kind: "text" }> => o.kind === "text")
    .map((o) => ({ text: o.text, x: o.x, y: o.y, fontSize: o.fontSize }));
  const loudness = timelineLoudness(project, peaks, 0.5);

  const result = videoNumbers({
    duration,
    vertical,
    pieces,
    cues,
    captionsShown: project.captions.visible,
    captionsY: project.subtitleStyle.y,
    texts,
    loudness,
    step: 0.5,
  });

  if (isTikTok(project)) {
    return { ...result, hidden: textOutsideBox(project) };
  }

  return result;
}

export function projectRisks(project: VideoProject, peaks: Record<string, PeakData>, laughStarts: number[] | null, laughter: { assetId: string; start: number; end: number }[] | null = null): Risk[] {
  const duration = videoLength(project);
  const pieces = timelinePieces(project).map((p) => ({ start: p.start, end: p.end, still: p.still }));
  const cues = project.cues.map((c) => ({ start: c.start, end: c.end }));
  const loudness = timelineLoudness(project, peaks, 0.5);

  return swipeRisks({
    duration,
    pieces,
    cues,
    loudness,
    step: 0.5,
    laughs: laughStarts,
    laughter: laughterOnTimeline(project, laughter),
  });
}

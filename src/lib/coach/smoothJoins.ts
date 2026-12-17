import type { VideoProject } from "@/lib/models/project";
import { rippleTimeline } from "@/lib/models/ripple";
import type { JoinReport } from "@/lib/coach/roughJoins";

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function applySmooth(draft: VideoProject, reports: JoinReport[]): number {
  const base = structuredClone(draft);
  let count = 0;

  const tightStarts = new Map<string, number>();
  const tightEnds = new Map<string, number>();

  for (const report of reports) {
    for (const issue of report.issues) {
      if (issue.kind === "tight-start") {
        const current = tightStarts.get(issue.clipId) ?? 0;
        if (issue.early > current) {
          tightStarts.set(issue.clipId, issue.early);
        }
      } else if (issue.kind === "tight-end") {
        const current = tightEnds.get(issue.clipId) ?? 0;
        if (issue.later > current) {
          tightEnds.set(issue.clipId, issue.later);
        }
      }
    }
  }

  for (const [clipId, early] of tightStarts) {
    const clip = draft.clips.find((c) => c.id === clipId);
    if (!clip) continue;
    if ((clip.speed ?? 1) !== 1) continue;
    const newInPoint = round3(Math.max(0, clip.inPoint - early));
    if (newInPoint !== clip.inPoint) {
      clip.inPoint = newInPoint;
      count++;
    }
  }

  for (const [clipId, later] of tightEnds) {
    const clip = draft.clips.find((c) => c.id === clipId);
    if (!clip) continue;
    if ((clip.speed ?? 1) !== 1) continue;
    const newOutPoint = round3(Math.min(clip.duration, clip.outPoint + later));
    if (newOutPoint !== clip.outPoint) {
      clip.outPoint = newOutPoint;
      count++;
    }
  }

  for (const report of reports) {
    for (const issue of report.issues) {
      if (issue.kind !== "picture-jump") continue;
      const idx = draft.clips.findIndex((c) => c.id === issue.clipId);
      if (idx === -1) continue;
      const clip = draft.clips[idx];
      if (clip.transition.type !== "none") continue;
      if (idx === draft.clips.length - 1) continue;
      clip.transition = { type: "fade", duration: 0.2 };
      count++;
    }
  }

  if (count > 0) {
    rippleTimeline(base, draft);
  }

  for (const report of reports) {
    for (const issue of report.issues) {
      if (issue.kind !== "tiny-captions") continue;
      for (const group of issue.groups) {
        const foundCues = group
          .map((id) => draft.cues.find((c) => c.id === id))
          .filter((c): c is NonNullable<typeof c> => c !== undefined);

        if (foundCues.length < 2) continue;

        foundCues.sort((a, b) => a.start - b.start);

        const first = foundCues[0];
        const last = foundCues[foundCues.length - 1];

        const mergedText = foundCues.map((c) => c.text).join(" ");
        const allHaveWords = foundCues.every((c) => c.words && c.words.length > 0);
        let mergedWords: typeof first.words | undefined;
        if (allHaveWords) {
          mergedWords = foundCues.flatMap((c) => c.words!);
        }

        const mergedCue = {
          ...first,
          text: mergedText,
          start: first.start,
          end: last.end,
          ...(mergedWords ? { words: mergedWords } : {}),
        };
        if (!mergedWords) {
          delete mergedCue.words;
        }

        const idsToRemove = new Set(foundCues.map((c) => c.id));
        draft.cues = draft.cues.filter((c) => !idsToRemove.has(c.id));
        draft.cues.push(mergedCue);
        draft.cues.sort((a, b) => a.start - b.start);

        count++;
      }
    }
  }

  return count;
}

import type { VideoProject } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";
import { rippleTimeline } from "@/lib/models/ripple";
import { duplicateClip, splitClipAt } from "@/lib/models/clipOps";
import { type AreaResult, NOT_POSSIBLE, parseClock, fmtClock, pieceOf, pieceNumber, pieceLength } from "@/lib/chat/areas/shared";

export type ClipsChange =
  | { type: "join_fade"; summary: string; clipIds: string[]; fade: "fade" | "fadeblack" | "none" }
  | { type: "split_piece"; summary: string; at: number }
  | { type: "speed"; summary: string; clipIds: string[]; speed: number }
  | { type: "duplicate_piece"; summary: string; clipId: string }
  | { type: "extend_piece"; summary: string; clipId: string; start: number; end: number };

export function planClips(project: VideoProject, e: Record<string, unknown>): AreaResult<ClipsChange> {
  if (e.type === "join_fade") {
    const kind = e.kind;
    let fade: "fade" | "fadeblack" | "none";
    if (kind === "dissolve") {
      fade = "fade";
    } else if (kind === "fade") {
      fade = "fadeblack";
    } else if (kind === "cut") {
      fade = "none";
    } else {
      return { refused: NOT_POSSIBLE };
    }

    if (project.clips.length < 2) {
      return { refused: "There is only one piece, so there is no join." };
    }

    let targets: typeof project.clips;
    if (e.piece !== undefined) {
      const clip = pieceOf(project, e.piece);
      if (!clip || clip === project.clips[project.clips.length - 1]) {
        return { refused: `There is no join after piece ${String(e.piece)}.` };
      }
      targets = [clip];
    } else {
      targets = project.clips.slice(0, -1);
    }

    if (fade !== "none") {
      targets = targets.filter((clip) => {
        const index = project.clips.findIndex((c) => c.id === clip.id);
        const next = project.clips[index + 1];
        return pieceLength(clip) >= 1 && next && pieceLength(next) >= 1;
      });
      if (targets.length === 0) {
        return { refused: "Those pieces are too short to fade." };
      }
    }

    targets = targets.filter((clip) => clip.transition.type !== fade);
    if (targets.length === 0) {
      return { refused: "Those joins are already set that way." };
    }

    const clipIds = targets.map((c) => c.id);
    let W: string;
    if (fade === "fade") {
      W = "Dissolve";
    } else if (fade === "fadeblack") {
      W = "Fade through black";
    } else {
      W = "Plain cut";
    }
    let summary: string;
    if (targets.length === 1) {
      const n = pieceNumber(project, targets[0].id);
      summary = `${W} after piece ${n}`;
    } else {
      summary = `${W} between all ${project.clips.length} pieces`;
    }
    return { change: { type: "join_fade", summary, clipIds, fade } };
  }

  if (e.type === "split_piece") {
    const at = parseClock(e.at);
    if (at === null) {
      return { refused: NOT_POSSIBLE };
    }
    const layouts = layoutClips(project.clips);
    const layout = layouts.find((l) => l.start < at && at < l.end);
    if (!layout || Math.abs(at - layout.start) < 0.2 || Math.abs(at - layout.end) < 0.2) {
      return { refused: "There is already a join there." };
    }
    return { change: { type: "split_piece", summary: `Split at ${fmtClock(at)}`, at } };
  }

  if (e.type === "speed") {
    const speed = e.speed;
    if (typeof speed !== "number" || speed < 0.5 || speed > 2) {
      return { refused: "Speed can be from 0.5 to 2 times." };
    }
    let targets: typeof project.clips;
    if (e.piece !== undefined) {
      const clip = pieceOf(project, e.piece);
      if (!clip) {
        return { refused: NOT_POSSIBLE };
      }
      targets = [clip];
    } else {
      targets = project.clips;
    }
    targets = targets.filter((clip) => clip.speed !== speed);
    if (targets.length === 0) {
      return { refused: "That is already the speed." };
    }
    const clipIds = targets.map((c) => c.id);
    let summary: string;
    if (e.piece !== undefined) {
      const n = pieceNumber(project, targets[0].id);
      summary = `Piece ${n} at ${speed}× speed`;
    } else {
      summary = `Whole video at ${speed}× speed`;
    }
    return { change: { type: "speed", summary, clipIds, speed } };
  }

  if (e.type === "duplicate_piece") {
    const clip = pieceOf(project, e.piece);
    if (!clip) {
      return { refused: NOT_POSSIBLE };
    }
    const n = pieceNumber(project, clip.id);
    return { change: { type: "duplicate_piece", summary: `Piece ${n} again, right after it`, clipId: clip.id } };
  }

  if (e.type === "extend_piece") {
    const pieceNum = e.piece;
    if (
      typeof pieceNum !== "number" ||
      !Number.isInteger(pieceNum) ||
      pieceNum < 1 ||
      pieceNum > project.clips.length
    ) {
      return { refused: "No such piece." };
    }

    const clip = project.clips[pieceNum - 1];

    const rawStart = e.start;
    const rawEnd = e.end;
    const startGiven = rawStart !== undefined && rawStart !== null;
    const endGiven = rawEnd !== undefined && rawEnd !== null;

    let startVal = 0;
    let endVal = 0;

    if (startGiven) {
      if (typeof rawStart !== "number" || rawStart < 0) {
        return { refused: "Give the seconds to add as positive numbers." };
      }
      startVal = rawStart;
    }
    if (endGiven) {
      if (typeof rawEnd !== "number" || rawEnd < 0) {
        return { refused: "Give the seconds to add as positive numbers." };
      }
      endVal = rawEnd;
    }

    if (startVal === 0 && endVal === 0) {
      return { refused: "Say how many seconds to add." };
    }

    if (clip.still) {
      return { refused: "That piece is a picture. Change how long it stays on screen instead." };
    }

    const availableBefore = Math.max(0, clip.inPoint / clip.speed);
    const availableAfter = Math.max(0, (clip.duration - clip.outPoint) / clip.speed);

    const giveStart = Math.min(startVal, availableBefore);
    const giveEnd = Math.min(endVal, availableAfter);

    if (giveStart < 0.05 && giveEnd < 0.05) {
      return { refused: "There is no more of that video to show there." };
    }

    const roundedStart = Math.round(giveStart * 100) / 100;
    const roundedEnd = Math.round(giveEnd * 100) / 100;

    const parts: string[] = [];
    if (roundedStart > 0) {
      parts.push(`${roundedStart} s more at the start`);
    }
    if (roundedEnd > 0) {
      parts.push(`${roundedEnd} s more at the end`);
    }

    let summary = `Make piece ${pieceNum} longer: ${parts.join(" and ")}`;
    if (roundedStart < startVal || roundedEnd < endVal) {
      summary += " (that is all there is)";
    }

    return { change: { type: "extend_piece", summary, clipId: clip.id, start: roundedStart, end: roundedEnd } };
  }

  return null;
}

export function applyClips(draft: VideoProject, change: ClipsChange): boolean {
  if (change.type === "join_fade") {
    const base = structuredClone(draft);
    for (const id of change.clipIds) {
      const clip = draft.clips.find((c) => c.id === id);
      if (clip) {
        clip.transition = { type: change.fade, duration: 0.5 };
      }
    }
    rippleTimeline(base, draft);
    return true;
  }
  if (change.type === "speed") {
    const base = structuredClone(draft);
    for (const id of change.clipIds) {
      const clip = draft.clips.find((c) => c.id === id);
      if (clip) {
        clip.speed = change.speed;
      }
    }
    rippleTimeline(base, draft);
    return true;
  }
  if (change.type === "split_piece") {
    return splitClipAt(draft, change.at) !== null;
  }
  if (change.type === "duplicate_piece") {
    const base = structuredClone(draft);
    const id = duplicateClip(draft, change.clipId);
    if (id === null) {
      return false;
    }
    rippleTimeline(base, draft);
    return true;
  }
  if (change.type === "extend_piece") {
    const base = structuredClone(draft);
    const clip = draft.clips.find((c) => c.id === change.clipId);
    if (!clip) {
      return false;
    }
    clip.inPoint = Math.max(0, clip.inPoint - change.start * clip.speed);
    clip.outPoint = Math.min(clip.duration, clip.outPoint + change.end * clip.speed);
    rippleTimeline(base, draft);
    return true;
  }
  return false;
}

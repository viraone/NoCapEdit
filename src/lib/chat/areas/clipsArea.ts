import type { VideoProject } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";
import { rippleTimeline } from "@/lib/models/ripple";
import { duplicateClip, splitClipAt } from "@/lib/models/clipOps";
import { type AreaResult, NOT_POSSIBLE, parseClock, fmtClock, pieceOf, pieceNumber, pieceLength } from "@/lib/chat/areas/shared";
import { mendTargets, type MendTarget } from "@/lib/chat/finishSentence";
import { planKeepParts } from "@/lib/chat/keepParts";

export const CLIPS_ACTIONS: readonly string[] = ["finish_sentence", "keep_parts"];

export type ClipsChange =
  | { type: "join_fade"; summary: string; clipIds: string[]; fade: "fade" | "fadeblack" | "none" }
  | { type: "split_piece"; summary: string; at: number }
  | { type: "speed"; summary: string; clipIds: string[]; speed: number }
  | { type: "duplicate_piece"; summary: string; clipId: string }
  | { type: "extend_piece"; summary: string; clipId: string; start: number; end: number }
  | { type: "finish_sentence"; summary: string; targets: MendTarget[]; spell?: { from: string; to: string }[] }
  | { type: "keep_parts"; summary: string; parts: string[]; leaveOut: string[]; target?: number };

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
      // The words are quoted so that a producer's "make sure that word shows" is seen to be covered.
      const tail = project.cues.map((c) => c.text.trim()).join(" ").split(/\s+/).filter(Boolean).slice(-9).join(" ");
      const kept = pieceNum === project.clips.length && tail
        ? `, and "${tail.split(" ").pop()}" still shows as the last word of the captions ("…${tail}")`
        : "";
      parts.push(`${roundedEnd} s more at the end${kept}`);
    }

    // The piece is named by where it starts, as the producer names it ("the 00:45 clip", "the final clip").
    const at = layoutClips(project.clips)[pieceNum - 1]?.start ?? 0;
    const which = pieceNum === project.clips.length && pieceNum > 1 ? ", the final clip" : "";
    let summary = `Make piece ${pieceNum} (at ${fmtClock(Math.floor(at))}${which}) longer: ${parts.join(" and ")}`;
    if (roundedStart < startVal || roundedEnd < endVal) {
      summary += " (that is all there is)";
    }

    return { change: { type: "extend_piece", summary, clipId: clip.id, start: roundedStart, end: roundedEnd } };
  }

  if (e.type === "finish_sentence") {
    const rawAt = e.at;
    let seconds: number | null = null;

    if (typeof rawAt === "number") {
      seconds = rawAt;
    } else if (typeof rawAt === "string") {
      if (rawAt === "start") {
        seconds = 0;
      } else if (rawAt === "end") {
        const layouts = layoutClips(project.clips);
        if (layouts.length === 0) {
          return { refused: NOT_POSSIBLE };
        }
        seconds = layouts[layouts.length - 1].end;
      } else {
        seconds = parseClock(rawAt);
      }
    }

    if (seconds === null) {
      return { refused: NOT_POSSIBLE };
    }

    const r = mendTargets(project, seconds);
    if ("refused" in r) {
      return { refused: r.refused };
    }

    let summary: string;
    if (r.length === 1) {
      if (r[0].side === "start") {
        summary = "Bring back the words cut off at the start, so the first sentence is whole";
      } else {
        summary = "Bring back the words cut off at the end, so the last sentence finishes";
      }
    } else {
      const endTarget = r.find((t) => t.side === "end");
      let joinTime = 0;
      if (endTarget) {
        const layouts = layoutClips(project.clips);
        const layout = layouts.find((l) => l.clip.outPoint === endTarget.source);
        if (layout) {
          joinTime = layout.end;
        }
      }
      const mins = Math.floor(joinTime / 60);
      const secs = Math.floor(joinTime % 60);
      const timeStr = `${mins}:${secs.toString().padStart(2, "0")}`;
      summary = `Bring back the words cut out at ${timeStr}, so the sentence is whole`;
    }

    return { change: { type: "finish_sentence", summary, targets: r } };
  }

  if (e.type === "keep_parts") {
    const got = planKeepParts(e);
    if ("refused" in got) {
      return { refused: got.refused };
    }
    return { change: got.change };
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
    const layouts = layoutClips(draft.clips);
    // Text or a picture that stayed up to the end of the video (an end card) still does.
    const oldEnd = Math.max(...layoutClips(base.clips).map((l) => l.end));
    const newEnd = Math.max(...layouts.map((l) => l.end));
    if (change.end > 0 && newEnd > oldEnd) {
      const held = new Set(base.overlays.filter((o) => o.end >= oldEnd - 0.1).map((o) => o.id));
      draft.overlays = draft.overlays.map((o) => (held.has(o.id) ? { ...o, end: newEnd } : o));
    }
    const layout = layouts.find((l) => l.clip.id === change.clipId);
    if (layout) {
      const S = layout.start;
      const E = layout.end;
      if (change.start > 0) {
        const first = draft.cues.find((c) => c.start >= S && c.start <= S + change.start + 0.15);
        if (first) {
          draft.cues = draft.cues.map((cue) => {
            if (cue.id !== first.id) {
              return cue;
            }
            const words = cue.words
              ? cue.words.map((w, i) => (i === 0 ? { ...w, start: S } : w))
              : cue.words;
            return { ...cue, start: S, words };
          });
        }
      }
      if (change.end > 0) {
        // A caption may already run past the video's end: it counts too, and is brought back to the end.
        const candidates = draft.cues.filter((c) => c.start >= S && c.start < E && c.end >= E - change.end - 0.15);
        const last = candidates[candidates.length - 1];
        if (last) {
          draft.cues = draft.cues.map((cue) => {
            if (cue.id !== last.id) {
              return cue;
            }
            const words = cue.words
              ? cue.words.map((w, i) => (i === cue.words!.length - 1 ? { ...w, end: E } : w))
              : cue.words;
            return { ...cue, end: E, words };
          });
          // A last word left alone in its own caption joins the line it finishes.
          const at = draft.cues.findIndex((c) => c.id === last.id);
          const word = draft.cues[at];
          const line = draft.cues[at - 1];
          if (line && !word.text.trim().includes(" ") && word.start - line.end < 0.1 && !/[.!?]$/.test(line.text.trim())) {
            const joined = { ...line, end: word.end, text: `${line.text.trim()} ${word.text.trim()}`, words: line.words && word.words ? [...line.words, ...word.words] : undefined };
            draft.cues = [...draft.cues.slice(0, at - 1), joined, ...draft.cues.slice(at + 1)];
          }
        }
      }
    }
    return true;
  }
  if (change.type === "finish_sentence") {
    return false;
  }
  if (change.type === "keep_parts") {
    return false;
  }
  return false;
}

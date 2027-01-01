import type { VideoProject, CaptionCue } from "@/lib/models/project";
import { sortedUppers, upperLength, moveUpperPiece } from "@/lib/models/upper";
import { type AreaResult, parseClock, fmtClock } from "@/lib/chat/areas/shared";

export const TIMING_TYPES: readonly string[] = ["caption_time", "upper_time"];

export type TimingChange =
  | {
      type: "caption_time";
      summary: string;
      cueIds: string[];
      words: string;
      from?: number;
      to?: number;
    }
  | { type: "upper_time"; summary: string; upperId: string; from: number };

function norm(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function findCue(
  project: VideoProject,
  words: string,
  at: number | null
): CaptionCue | null {
  const cues = project.cues;
  if (cues.length === 0) {
    return null;
  }
  if (words) {
    const w = norm(words);
    const matches = cues.filter((c) => {
      const t = norm(c.text);
      return t === w || t.includes(w);
    });
    if (matches.length > 0) {
      if (matches.length === 1) {
        return matches[0];
      }
      if (at !== null) {
        return matches.reduce((best, c) =>
          Math.abs(c.start - at) < Math.abs(best.start - at) ? c : best
        );
      }
      return matches[0];
    }
  }
  if (at !== null) {
    let best: CaptionCue | null = null;
    for (const c of cues) {
      if (Math.abs(c.start - at) <= 0.6) {
        if (!best || Math.abs(c.start - at) < Math.abs(best.start - at)) {
          best = c;
        }
      }
    }
    return best;
  }
  return null;
}

export function planTiming(
  project: VideoProject,
  e: Record<string, unknown>
): AreaResult<TimingChange> {
  const type = e.type;
  if (typeof type !== "string" || !TIMING_TYPES.includes(type)) {
    return null;
  }

  if (type === "caption_time") {
    const from = e.from !== undefined ? parseClock(e.from) : null;
    const to = e.to !== undefined ? parseClock(e.to) : null;
    if (from === null && to === null) {
      return { refused: "Say when the caption should start or end." };
    }
    const words = typeof e.words === "string" ? e.words.trim() : "";
    const at = e.at !== undefined ? parseClock(e.at) : null;
    const cue = findCue(project, words, at);
    if (!cue) {
      return { refused: "There is no caption with those words or at that time." };
    }
    if (from !== null && to !== null && to <= from) {
      return { refused: "The caption would end before it starts." };
    }
    const newStart = from ?? cue.start;
    const newEnd = to ?? cue.end;
    let summary: string;
    if (from !== null && to !== null) {
      summary = `Caption "${cue.text}" shows from ${fmtClock(newStart)} to ${fmtClock(newEnd)}`;
    } else if (from !== null) {
      summary = `Caption "${cue.text}" starts at ${fmtClock(newStart)}`;
    } else {
      summary = `Caption "${cue.text}" ends at ${fmtClock(newEnd)}`;
    }
    return {
      change: {
        type: "caption_time",
        summary,
        cueIds: [cue.id],
        words: cue.text,
        ...(from !== null ? { from } : {}),
        ...(to !== null ? { to } : {}),
      },
    };
  }

  const label = typeof e.piece === "string" ? e.piece.trim().toUpperCase() : "";
  const match = /^U(\d+)$/.exec(label);
  const sorted = sortedUppers(project.uppers);
  if (!match) {
    return { refused: "There is no top-track piece with that number." };
  }
  const index = parseInt(match[1], 10) - 1;
  const piece = sorted[index];
  if (!piece) {
    return { refused: "There is no top-track piece with that number." };
  }
  const from = parseClock(e.from);
  if (from === null) {
    return { refused: "Say when the top-track piece should start." };
  }
  const summary = `Top-track "${piece.clip.name}" starts at ${fmtClock(from)}`;
  return {
    change: { type: "upper_time", summary, upperId: piece.clip.id, from },
  };
}

export function applyTiming(draft: VideoProject, change: TimingChange): boolean {
  if (change.type === "caption_time") {
    let cue = draft.cues.find((c) => c.id === change.cueIds[0]);
    if (!cue) {
      const w = norm(change.words);
      cue = draft.cues.find((c) => norm(c.text) === w || norm(c.text).includes(w));
    }
    if (!cue) {
      return false;
    }
    const newStart = change.from ?? cue.start;
    const newEnd = change.to ?? cue.end;
    if (newEnd - newStart < 0.1) {
      return false;
    }
    if (newStart === cue.start && newEnd === cue.end) {
      return false;
    }
    const oldSpan = cue.end - cue.start;
    const newSpan = newEnd - newStart;
    if (cue.words && cue.words.length > 0 && oldSpan > 0) {
      for (const w of cue.words) {
        w.start = newStart + ((w.start - cue.start) / oldSpan) * newSpan;
        w.end = newStart + ((w.end - cue.start) / oldSpan) * newSpan;
      }
    }
    cue.start = newStart;
    cue.end = newEnd;
    draft.cues.sort((a, b) => a.start - b.start);
    return true;
  }

  const uppers = draft.uppers ?? [];
  const piece = uppers.find((u) => u.clip.id === change.upperId);
  if (!piece) {
    return false;
  }
  const result = moveUpperPiece(uppers, change.upperId, change.from);
  const moved = result.find((u) => u.clip.id === change.upperId);
  if (!moved || moved.start === piece.start) {
    return false;
  }
  draft.uppers = result;
  return true;
}

export function upperLines(project: VideoProject): string[] {
  return sortedUppers(project.uppers).map((u, i) => {
    const end = u.start + upperLength(u.clip);
    return `- U${i + 1} ${fmtClock(u.start)} to ${fmtClock(end)}: "${u.clip.name}"`;
  });
}

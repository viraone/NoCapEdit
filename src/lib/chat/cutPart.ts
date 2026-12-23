import type { VideoProject } from "@/lib/models/project";
import type { PlannedChange } from "@/lib/chat/changeTypes";
import { findPhraseMatch } from "@/lib/chat/trimToWords";
import { removedWordsBetween } from "@/lib/chat/cutBetween";
import { projectDuration, layoutClips } from "@/lib/models/timeline";

export interface CutPartCtx {
  project: VideoProject;
  must: { start: number; end: number } | null;
  toSec: (v: unknown) => number | null;
  clock: (s: number) => string;
}

const SAY_WORDS = "Say the first and the last words of the part to cut.";
const NO_CAPTIONS = "There are no captions to search yet.";
const TOO_SHORT = "That part is too short to cut.";
const EDGE = 0.5;
const TOO_MUCH = "That would cut most of the video. Say which parts to keep instead.";

function wordField(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > 200) return null;
  return trimmed;
}

function aboutField(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, 60).trim();
}

export function planCutPart(
  entry: Record<string, unknown>,
  ctx: CutPartCtx
): { changes: PlannedChange[]; refused: string[] } {
  const refused: string[] = [];
  try {
    const e: Record<string, unknown> =
      entry && typeof entry === "object" ? entry : {};
    let startOn = wordField(e.start_on);
    let endAfter = wordField(e.end_after);

    const after = wordField(e.after);
    const before = wordField(e.before);
    let atHint: number | null = null;
    if (after !== null || before !== null) {
      const r = removedWordsBetween(ctx.project, after, before);
      if ("refused" in r) {
        return { changes: [], refused: [r.refused] };
      }
      if (r.startOn !== undefined) {
        startOn = r.startOn;
      }
      if (r.endAfter !== undefined) {
        endAfter = r.endAfter;
      }
      if (r.at !== undefined) {
        atHint = r.at;
      }
    }

    if (startOn === null || endAfter === null) {
      return { changes: [], refused: [SAY_WORDS] };
    }

    const project = ctx.project;
    if (!project || !project.cues || project.cues.length === 0) {
      return { changes: [], refused: [NO_CAPTIONS] };
    }

    let atSec: number | null = atHint;
    if (atSec === null) {
      try {
        const at = ctx.toSec(e.at);
        atSec = typeof at === "number" && Number.isFinite(at) ? at : null;
      } catch {
        atSec = null;
      }
    }

    const start = findPhraseMatch(project, startOn, atSec, undefined, refused);
    if (!start) {
      return { changes: [], refused };
    }

    const end = findPhraseMatch(project, endAfter, null, start.range.from);
    if (!end || end.range.to <= start.range.from + 0.01) {
      refused.push(`I could not find "${endAfter}" after "${startOn}".`);
      return { changes: [], refused };
    }

    // A part that begins or ends within half a second of the video's edge is cut right to
    // the edge, so no sliver of video is left before or after it.
    const total = projectDuration(project.clips, project.uppers);
    let from = start.range.from < EDGE ? 0 : start.range.from;
    let to = total - end.range.to < EDGE ? total : end.range.to;

    // Snap edges to joins in silence to avoid splitting tiny pieces
    const layouts = layoutClips(project.clips);
    const joins: number[] = [];
    for (let i = 1; i < layouts.length; i++) {
      joins.push(layouts[i].start);
    }

    if (joins.length > 0) {
      // Snap END edge
      let nextStart = Infinity;
      for (const cue of project.cues) {
        const words = cue.words || [];
        for (const word of words) {
          if (word.start >= to - 0.02) {
            if (word.start < nextStart) {
              nextStart = word.start;
            }
          }
        }
      }
      const endLimit = Math.min(nextStart, to + 0.5);
      let bestEndJoin = -Infinity;
      for (const j of joins) {
        if (j >= to && j <= endLimit) {
          if (j > bestEndJoin) {
            bestEndJoin = j;
          }
        }
      }
      if (bestEndJoin !== -Infinity) {
        to = bestEndJoin;
      }

      // Snap START edge
      let prevEnd = -Infinity;
      for (const cue of project.cues) {
        const words = cue.words || [];
        for (const word of words) {
          if (word.end <= from + 0.02) {
            if (word.end > prevEnd) {
              prevEnd = word.end;
            }
          }
        }
      }
      const startLimit = Math.max(prevEnd, from - 0.5);
      let bestStartJoin = Infinity;
      for (const j of joins) {
        if (j >= startLimit && j <= from) {
          if (j < bestStartJoin) {
            bestStartJoin = j;
          }
        }
      }
      if (bestStartJoin !== Infinity) {
        from = bestStartJoin;
      }
    }

    if (to - from < 0.2) {
      refused.push(TOO_SHORT);
      return { changes: [], refused };
    }

    if (to - from > 0.7 * total) {
      refused.push(TOO_MUCH);
      return { changes: [], refused };
    }

    if (
      ctx.must &&
      Math.min(to, ctx.must.end) - Math.max(from, ctx.must.start) > 0.05
    ) {
      refused.push(
        `That would cut the line your video is about (said from ${ctx.clock(ctx.must.start)} to ${ctx.clock(ctx.must.end)}). Change the promise card first if you want that.`
      );
      return { changes: [], refused };
    }

    const about = aboutField(e.about);
    const summary = about
      ? `Cut the part about ${about} (${ctx.clock(from)} to ${ctx.clock(to)}): "${startOn} … ${endAfter}"`
      : `Cut from "${startOn}" to "${endAfter}" (${ctx.clock(from)} to ${ctx.clock(to)})`;
    const change: PlannedChange = {
      type: "cut_words",
      summary,
      ranges: [{ from, to }],
    };
    return { changes: [change], refused };
  } catch {
    return {
      changes: [],
      refused:
        refused.length > 0 ? refused : ["That request could not be planned."],
    };
  }
}

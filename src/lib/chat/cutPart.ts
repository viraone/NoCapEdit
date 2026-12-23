import type { VideoProject } from "@/lib/models/project";
import type { PlannedChange } from "@/lib/chat/changeTypes";
import { findPhraseMatch } from "@/lib/chat/trimToWords";
import { projectDuration } from "@/lib/models/timeline";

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
    const startOn = wordField(e.start_on);
    const endAfter = wordField(e.end_after);
    if (startOn === null || endAfter === null) {
      return { changes: [], refused: [SAY_WORDS] };
    }

    const project = ctx.project;
    if (!project || !project.cues || project.cues.length === 0) {
      return { changes: [], refused: [NO_CAPTIONS] };
    }

    let atSec: number | null = null;
    try {
      const at = ctx.toSec(e.at);
      atSec = typeof at === "number" && Number.isFinite(at) ? at : null;
    } catch {
      atSec = null;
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
    const from = start.range.from < EDGE ? 0 : start.range.from;
    const to = total - end.range.to < EDGE ? total : end.range.to;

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

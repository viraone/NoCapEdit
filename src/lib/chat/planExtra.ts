import type { PlannedChange } from "@/lib/chat/changeTypes";
import { biggestLaughs, laughWindow, keepOnly, fitWindow, type LaughSpan, type Line } from "@/lib/chat/reelRanges";

function fmtTime(s: number): string {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

function parseAt(at: unknown): number | null {
  if (typeof at === "number") return at;
  if (typeof at === "string") {
    const parts = at.split(":");
    if (parts.length === 2) {
      const m = parseFloat(parts[0]);
      const s = parseFloat(parts[1]);
      if (!isNaN(m) && !isNaN(s)) return m * 60 + s;
    }
  }
  return null;
}

function findLaugh(laughs: LaughSpan[], at: number | null): LaughSpan | null {
  if (laughs.length === 0) return null;
  if (at === null) {
    return [...laughs].sort((a, b) => b.score - a.score)[0];
  }
  let best: LaughSpan | null = null;
  let minDist = Infinity;
  for (const l of laughs) {
    const dist = Math.abs(l.start - at);
    if (dist < minDist) {
      minDist = dist;
      best = l;
    }
  }
  if (best && minDist <= 8) return best;
  return null;
}

export function planExtra(
  entry: Record<string, unknown>,
  ctx: { total: number; laughs: LaughSpan[] | null; cues: Line[]; must: Line | null; sizeScale: number; reserve: number }
): { change: PlannedChange } | { refused: string } | null {
  const type = entry.type;

  if (type === "keep_laughs") {
    if (ctx.laughs === null) return { refused: "I have not listened for laughs on this video yet. Press Measure again on the Hook tab, then ask." };
    if (ctx.laughs.length === 0) return { refused: "I did not hear any laughs in this video." };

    let count = entry.count;
    if (count === undefined) count = 3;
    if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > 10) count = 3;
    const c = count as number;

    const chosen = biggestLaughs(ctx.laughs, c);
    const windows = chosen.map((l) => laughWindow(l, ctx.cues, ctx.total));
    if (ctx.must) windows.push({ from: ctx.must.start, to: ctx.must.end });

    const ranges = keepOnly(windows, ctx.total);
    if (ranges.length === 0) return { refused: "That would not cut anything." };

    const cutSecs = ranges.reduce((sum, r) => sum + (r.to - r.from), 0);
    const keptSecs = Math.round(ctx.total - cutSecs);
    const n = chosen.length;
    const laughWord = n === 1 ? "laugh" : "laughs";
    let summary = `Keep only the ${n} biggest ${laughWord} with their setup (about ${keptSecs} seconds long).`;
    if (ctx.must) summary += " Your promise line is kept too.";
    summary += " Music does not move with the cut";

    return { change: { type: "keep_laughs", summary, ranges } };
  }

  if (type === "fit_length") {
    const seconds = entry.seconds;
    if (typeof seconds !== "number" || seconds < 5 || seconds > 180) {
      return { refused: "A length must be between 5 and 180 seconds." };
    }
    const s = seconds as number;
    if (ctx.total <= s) {
      return { refused: `Your video is already ${s} seconds or shorter.` };
    }

    const w = fitWindow(ctx.total, s - ctx.reserve, ctx.laughs ?? [], ctx.cues, ctx.must);
    if (!w) return { refused: "Your promise line alone is longer than that." };

    const ranges = keepOnly([w], ctx.total);
    let summary = `Cut it to ${s} seconds: keeps ${fmtTime(w.from)} to ${fmtTime(w.to)}`;
    if (ctx.reserve > 0) {
      summary += ", plus the opening laugh";
    }
    if (ctx.laughs && ctx.laughs.length > 0) {
      summary += " (the part with the most laughing).";
    } else {
      summary += ".";
    }
    summary += " Music does not move with the cut";

    return { change: { type: "fit_length", summary, ranges } };
  }

  if (type === "open_with_laugh") {
    if (ctx.laughs === null) return { refused: "I have not listened for laughs on this video yet. Press Measure again on the Hook tab, then ask." };
    if (ctx.laughs.length === 0) return { refused: "I did not hear any laughs in this video." };

    const at = parseAt(entry.at);
    const laugh = findLaugh(ctx.laughs, at);

    if (at !== null && !laugh) {
      return { refused: `I did not hear a laugh near ${fmtTime(at)}.` };
    }
    if (!laugh) return { refused: "I did not hear any laughs in this video." };

    const from = Math.max(0, laugh.start - 3.5);
    const to = Math.min(ctx.total, laugh.start + 1.2);

    if (from < 0.05) return { refused: "That laugh is already at the start." };

    const summary = `Open with the laugh at ${fmtTime(laugh.start)}: a short copy of it plays first, nothing is removed`;
    return { change: { type: "open_with_laugh", summary, from, to } };
  }

  if (type === "zoom_laugh") {
    const at = parseAt(entry.at);
    let from: number;
    let to: number;
    let summary: string;

    if (at !== null) {
      const laugh = ctx.laughs ? findLaugh(ctx.laughs, at) : null;
      if (!laugh) {
        from = at - 1;
        to = at + 2;
        summary = `Zoom in at ${fmtTime(at)} for 3 seconds`;
      } else {
        from = laugh.start - 0.3;
        to = laugh.end + 0.5;
        summary = `Zoom in on the laugh at ${fmtTime(laugh.start)}`;
      }
    } else {
      if (ctx.laughs === null) return { refused: "I have not listened for laughs on this video yet. Press Measure again on the Hook tab, then ask." };
      if (ctx.laughs.length === 0) return { refused: "I did not hear any laughs in this video." };
      const laugh = findLaugh(ctx.laughs, null);
      if (!laugh) return { refused: "I did not hear any laughs in this video." };
      from = laugh.start - 0.3;
      to = laugh.end + 0.5;
      summary = `Zoom in on the laugh at ${fmtTime(laugh.start)}`;
    }

    from = Math.max(0, Math.min(ctx.total, from));
    to = Math.max(0, Math.min(ctx.total, to));

    if (to - from < 0.3) return { refused: "There is nothing to zoom in on there." };

    return { change: { type: "zoom_laugh", summary, from, to } };
  }

  if (type === "caption_size") {
    const size = entry.size;
    let scale: number;
    if (size === "big") scale = 1.35;
    else if (size === "normal") scale = 1;
    else if (size === "small") scale = 0.8;
    else return { refused: "Caption size must be big, normal or small." };

    if (ctx.sizeScale === scale) return { refused: "Captions are already that size." };

    const summary = `Make the captions ${size}`;
    return { change: { type: "caption_size", summary, scale } };
  }

  return null;
}

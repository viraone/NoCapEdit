import type { PlannedChange } from "@/lib/chat/changeTypes";
import { snapToQuote, type SpokenWord } from "@/lib/chat/quotedParts";
import { keepOnly, type Line, type Span } from "@/lib/chat/reelRanges";

export function planKeepTime(
  entry: Record<string, unknown>,
  ctx: { total: number; must: Line | null; hasMusic: boolean; toSec: (v: unknown) => number | null; clock: (t: number) => string; words?: SpokenWord[] }
): { change: PlannedChange } | { refused: string } {
  const keep = entry.keep;
  if (!Array.isArray(keep) || keep.length < 1 || keep.length > 20) {
    return { refused: "Give the parts to keep as times, for example from 0:50 to 0:56." };
  }

  const parts: Span[] = [];
  let quoted = false;
  for (const item of keep) {
    if (typeof item !== "object" || item === null) {
      return { refused: "Give the parts to keep as times, for example from 0:50 to 0:56." };
    }
    const rec = item as Record<string, unknown>;
    const fromRaw = ctx.toSec(rec.from);
    const toRaw = ctx.toSec(rec.to);
    if (fromRaw === null || toRaw === null) {
      return { refused: "Give the parts to keep as times, for example from 0:50 to 0:56." };
    }
    let from = Math.round(fromRaw * 100) / 100;
    let to = Math.round(toRaw * 100) / 100;
    if (from < 0) {
      from = 0;
    }
    if (to <= from) {
      return { refused: "The end of a part must be after its start." };
    }
    if (from >= ctx.total) {
      return { refused: `That is after the end of the video (${ctx.clock(ctx.total)}).` };
    }
    if (to > ctx.total) {
      to = ctx.total;
    }
    if (typeof rec.quote === "string" && ctx.words?.length) {
      const s = snapToQuote({ from, to, quote: rec.quote }, ctx.words);
      from = s.from;
      to = Math.min(s.to, ctx.total);
      quoted = quoted || s.startFound || s.endFound;
    }
    parts.push({ from, to });
  }

  parts.sort((a, b) => a.from - b.from);
  const asked = parts.map((p) => ({ ...p }));
  const windows = parts.map((p) => ({ ...p }));

  let mustAdded = false;
  if (ctx.must) {
    const inside = asked.some((p) => p.from <= ctx.must!.start && ctx.must!.end <= p.to);
    if (!inside) {
      windows.push({ from: ctx.must.start, to: ctx.must.end });
      mustAdded = true;
    }
  }

  const ranges = keepOnly(windows, ctx.total);
  if (ranges.length === 0) {
    return { refused: "That would not cut anything." };
  }

  const cutSecs = ranges.reduce((sum, r) => sum + (r.to - r.from), 0);
  const kept = ctx.total - cutSecs;
  if (kept < 1) {
    return { refused: "That would leave less than a second of video." };
  }

  const n = asked.length;
  const list = asked.map((p) => `${ctx.clock(p.from)} to ${ctx.clock(p.to)}`).join(", ");
  let summary = `Keep only ${n} ${n === 1 ? "part" : "parts"}: ${list} (about ${Math.round(kept)} seconds long)${quoted ? ", cut on the words you quoted" : ""}. Everything else is cut`;
  if (mustAdded) {
    summary += ". Your promise line is kept too";
  }
  if (ctx.hasMusic) {
    summary += "; music does not move with the cut";
  }

  return { change: { type: "fit_length", summary, ranges } };
}

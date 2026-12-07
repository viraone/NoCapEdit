import type { PlannedChange } from "@/lib/chat/changeTypes";

interface Laugh {
  start: number;
  end: number;
  score: number;
}

interface Range {
  from: number;
  to: number;
}

function overlap(a: Range, b: Range): number {
  const lo = Math.max(a.from, b.from);
  const hi = Math.min(a.to, b.to);
  return Math.max(0, hi - lo);
}

function fmtLaughTime(s: number): string {
  const min = Math.floor(s / 60);
  const sec = Math.floor(s - min * 60);
  return `${min}:${sec.toString().padStart(2, "0")}`;
}

function isUsable(part: Range, cuts: Range[]): boolean {
  // Merge cuts first to avoid double-counting overlapping seconds
  const sorted = [...cuts].sort((a, b) => a.from - b.from);
  const merged: Range[] = [];
  for (const c of sorted) {
    if (merged.length > 0 && c.from <= merged[merged.length - 1].to) {
      merged[merged.length - 1].to = Math.max(merged[merged.length - 1].to, c.to);
    } else {
      merged.push({ ...c });
    }
  }

  // Calculate total overlap of part with merged cuts
  let totalOverlap = 0;
  for (const cut of merged) {
    totalOverlap += overlap(part, cut);
  }
  
  const partLength = part.to - part.from;
  if (partLength - totalOverlap < 2.5) return false;

  // Check that something stays before `from`: from minus cut seconds before from >= 0.05
  let cutBefore = 0;
  for (const cut of merged) {
    cutBefore += overlap({ from: 0, to: part.from }, cut);
  }
  if (part.from - cutBefore < 0.05) return false;
  
  return true;
}

export function settleTeaser(
  changes: PlannedChange[],
  laughs: Laugh[],
): { changes: PlannedChange[]; refused: string[] } {
  const refused: string[] = [];

  // Collect cuts
  const cuts: Range[] = [];
  for (const c of changes) {
    if (
      c.type === "keep_laughs" ||
      c.type === "fit_length" ||
      c.type === "cut_words" ||
      c.type === "cut_fillers" ||
      c.type === "tighten_pauses"
    ) {
      cuts.push(...c.ranges);
    } else if (c.type === "cut_start") {
      cuts.push({ from: 0, to: c.seconds });
    }
  }

  // Find open_with_laugh change
  const owlIndex = changes.findIndex((c) => c.type === "open_with_laugh");
  if (owlIndex === -1) {
    return { changes: [...changes], refused };
  }

  const owl = changes[owlIndex] as Extract<PlannedChange, { type: "open_with_laugh" }>;
  const ownPart: Range = { from: owl.from, to: owl.to };

  if (isUsable(ownPart, cuts)) {
    // Keep as is
    return { changes: [...changes], refused };
  }

  // Try other laughs from highest score down
  const sorted = [...laughs].sort((a, b) => b.score - a.score);
  for (const laugh of sorted) {
    const part: Range = {
      from: Math.max(0, laugh.start - 3.5),
      to: laugh.start + 1.2,
    };
    if (isUsable(part, cuts)) {
      const newChange: PlannedChange = {
        type: "open_with_laugh",
        summary: `Open with the laugh at ${fmtLaughTime(laugh.start)}: a short copy of it plays first, nothing is removed`,
        from: part.from,
        to: part.to,
      };
      const result = [...changes];
      result[owlIndex] = newChange;
      return { changes: result, refused };
    }
  }

  // Drop it
  const result = changes.filter((_, i) => i !== owlIndex);
  refused.push(
    "No laugh in the part being kept can be moved to the front, so the opening stays as it is.",
  );
  return { changes: result, refused };
}

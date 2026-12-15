import type { Scene, SceneTag } from "@/lib/coach/watchVideo";

export type StoryPart = "opening" | "why" | "proof" | "ending" | "worry";
export interface StoryRow { part: StoryPart | null; shows: string; tags: SceneTag[] }
export interface StoryCheck { id: "opens" | "filter" | "ends" | "price"; ok: boolean; note: string }
export interface StoryPlan { rows: StoryRow[]; checks: StoryCheck[]; missing: StoryPart[] }

const PARTS: StoryPart[] = ["opening", "why", "proof", "ending", "worry"];

function fmt(t: number): string {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function lower(x: string): string {
  if (!x) return x;
  return x.charAt(0).toLowerCase() + x.slice(1);
}

function earliest(scenes: Scene[], tag: SceneTag): Scene | undefined {
  let best: Scene | undefined;
  for (const s of scenes) {
    if (s.tags.includes(tag)) {
      if (!best || s.time < best.time) best = s;
    }
  }
  return best;
}

export function partOf(label: string | undefined): StoryPart | null {
  if (!label) return null;
  const t = label.trim().toLowerCase();
  return (PARTS as string[]).includes(t) ? (t as StoryPart) : null;
}

export function scenesIn(scenes: Scene[], start: number, end: number): Scene[] {
  const inRange = scenes.filter((s) => s.time >= start && s.time <= end);
  if (inRange.length > 0) {
    return [...inRange].sort((a, b) => a.time - b.time);
  }
  const mid = (start + end) / 2;
  let best: Scene | undefined;
  let bestDist = Infinity;
  for (const s of scenes) {
    const d = Math.abs(s.time - mid);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  if (best && bestDist <= 8) return [best];
  return [];
}

export function storyPlan(
  pieces: { start: number; end: number; label?: string }[],
  scenes: Scene[] | undefined,
): StoryPlan | null {
  if (!scenes || scenes.length === 0) return null;
  if (pieces.length === 0) return null;

  const rows: StoryRow[] = pieces.map((piece) => {
    const part = partOf(piece.label);
    const found = scenesIn(scenes, piece.start, piece.end);
    const shows = found.length > 0 ? found[0].shows : "";
    const tags: SceneTag[] = [];
    for (const s of found) {
      for (const t of s.tags) {
        if (!tags.includes(t)) tags.push(t);
      }
    }
    return { part, shows, tags };
  });

  const hasPart = rows.some((r) => r.part !== null);
  const missing: StoryPart[] = [];
  if (hasPart) {
    for (const p of ["opening", "why", "proof", "ending"] as StoryPart[]) {
      if (!rows.some((r) => r.part === p)) missing.push(p);
    }
  }

  const checks: StoryCheck[] = [];

  // 1. opens
  const firstRow = rows[0];
  if (firstRow.tags.includes("product_in_use")) {
    checks.push({ id: "opens", ok: true, note: "Opens on the product doing something." });
  } else if (firstRow.tags.includes("problem")) {
    checks.push({ id: "opens", ok: true, note: "Opens on the problem." });
  } else {
    let note: string;
    if (firstRow.shows === "") {
      note = "The coach saw no picture for the opening.";
    } else {
      note = `Opens on a weaker picture (${lower(firstRow.shows)}).`;
    }
    const prod = earliest(scenes, "product_in_use");
    const prob = earliest(scenes, "problem");
    if (prod) {
      note += ` The product is first handled at ${fmt(prod.time)}.`;
    } else if (prob) {
      note += ` The problem is first shown at ${fmt(prob.time)}.`;
    } else {
      note += " The video never shows the product being handled.";
    }
    checks.push({ id: "opens", ok: false, note });
  }

  // 2. filter
  const anyRowFilter = rows.some((r) => r.tags.includes("filter"));
  if (anyRowFilter) {
    checks.push({ id: "filter", ok: true, note: "Shows the filter." });
  } else {
    const filterScene = earliest(scenes, "filter");
    if (filterScene) {
      checks.push({
        id: "filter",
        ok: false,
        note: `The filter is on screen at ${fmt(filterScene.time)}, but not in these pieces.`,
      });
    }
  }

  // 3. ends
  const lastRow = rows[rows.length - 1];
  if (lastRow.part === "worry") {
    checks.push({ id: "ends", ok: false, note: "Ends on a downside. End on the result or the verdict." });
  } else if (lastRow.tags.includes("cat")) {
    checks.push({ id: "ends", ok: true, note: "Ends on a cat." });
  } else if (
    (lastRow.tags.includes("product_in_use") || lastRow.tags.includes("product_still")) &&
    !lastRow.tags.includes("face")
  ) {
    checks.push({ id: "ends", ok: true, note: "Ends on the product." });
  } else {
    let note = "Ends on someone talking.";
    const catScene = earliest(scenes, "cat");
    if (catScene) {
      note += ` A cat is on screen at ${fmt(catScene.time)} if you want to end on it.`;
    }
    checks.push({ id: "ends", ok: true, note });
  }

  // 4. price
  const priceRe = /\$\s?\d|\bprice/i;
  for (const piece of pieces) {
    const found = scenesIn(scenes, piece.start, piece.end);
    const hit = found.find((s) => priceRe.test(s.shows));
    if (hit) {
      checks.push({
        id: "price",
        ok: false,
        note: `A price is on screen at ${fmt(hit.time)}. The brief says no prices in videos.`,
      });
      break;
    }
  }

  return { rows, checks, missing };
}

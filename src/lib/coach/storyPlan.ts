import type { Scene, SceneTag, Ending } from "@/lib/coach/watchVideo";
import { brokenRules } from "@/lib/coach/ruleCheck";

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

export function strongOpening(tags: SceneTag[], hookOpening = false): boolean {
  if (tags.includes("product_in_use") || tags.includes("problem")) return true;
  return hookOpening && tags.includes("product_still");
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
  pieces: { start: number; end: number; label?: string; words?: string }[],
  scenes: Scene[] | undefined,
): StoryPlan | null {
  if (!scenes || scenes.length === 0) return null;
  if (pieces.length === 0) return null;

  const rows: StoryRow[] = pieces.map((piece) => {
    const isHook = piece.label?.trim().toLowerCase() === "hook";
    const part = isHook ? "opening" : partOf(piece.label);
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
    const hasHook = pieces.some((p) => p.label?.trim().toLowerCase() === "hook");
    for (const p of ["opening", "why", "proof", "ending"] as StoryPart[]) {
      if (!rows.some((r) => r.part === p) && !(p === "proof" && hasHook)) missing.push(p);
    }
  }

  const checks: StoryCheck[] = [];

  // 1. opens
  const firstRow = rows[0];
  if (pieces[0].label?.trim().toLowerCase() === "hook") {
    const words = (pieces[0].words ?? "").trim();
    if (words === "") {
      checks.push({ id: "opens", ok: true, note: "Opens on the result line." });
    } else {
      const broken = brokenRules({
        words,
        seconds: Math.max(0, pieces[0].end - pieces[0].start),
        label: "Hook",
      });
      const found = broken.find((b) => b.id === "opening");
      if (!found) {
        checks.push({ id: "opens", ok: true, note: "Opens on the result line." });
      } else {
        checks.push({
          id: "opens",
          ok: false,
          note: "The opening line is not a result line yet. " + found.here + " Press Edit on the Opening to change it.",
        });
      }
    }
  } else if (firstRow.tags.includes("product_in_use")) {
    checks.push({ id: "opens", ok: true, note: "Opens on the product doing something." });
  } else if (firstRow.tags.includes("problem")) {
    checks.push({ id: "opens", ok: true, note: "Opens on the problem." });
  } else if (firstRow.tags.includes("product_still") && /litter\s*box/i.test(pieces[0].words ?? "")) {
    checks.push({ id: "opens", ok: true, note: "Opens on the product in place on the litter box, named in the opening line." });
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

export function storyRows(scenes: Scene[] | undefined, ending?: Ending, hookOpening = false): string[] {
  if (!scenes || scenes.length === 0) return [];
  const rows: string[] = [];

  // 1. Opening
  const sorted = [...scenes].sort((a, b) => a.time - b.time);
  const earliestScene = sorted[0];
  const openingScenes = scenes.filter((s) => s.time <= 3);
  const openingSet = openingScenes.length > 0 ? openingScenes : [earliestScene];
  const hasStrongOpen = openingSet.some((s) => strongOpening(s.tags, hookOpening));
  if (!hasStrongOpen) {
    const firstOpening = openingSet.reduce((a, b) => (a.time <= b.time ? a : b));
    let shows = firstOpening.shows;
    if (shows.endsWith(".")) shows = shows.slice(0, -1);
    let row = `Story: it opens on a weaker picture (${lower(shows)}).`;
    const prodEarliest = earliest(scenes, "product_in_use");
    const probEarliest = earliest(scenes, "problem");
    if (prodEarliest) {
      row += ` Open where the product is being handled, at ${fmt(prodEarliest.time)}.`;
    } else if (probEarliest) {
      row += ` Open where the problem shows, at ${fmt(probEarliest.time)}.`;
    } else {
      row += " The reel never shows the product being handled, so add a piece that does.";
    }
    rows.push(row);
  }

  // 2. Filter
  const hasFilter = scenes.some((s) => s.tags.includes("filter"));
  if (!hasFilter) {
    rows.push("Story: the filter is never on screen. Add the piece of the full video that shows it.");
  }

  // 3. Ending
  if (ending === "downside") {
    rows.push("Story: it ends on a downside. End on the result or on whether you would buy it.");
  }

  // 4. Price
  const priceRe = /\$\s?\d|\bprice/i;
  const priceScene = sorted.find((s) => priceRe.test(s.shows));
  if (priceScene) {
    rows.push(`Story: a price is on screen at ${fmt(priceScene.time)}. The brief says no prices in videos.`);
  }

  return rows.slice(0, 4);
}

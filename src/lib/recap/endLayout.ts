import type { TextOverlay } from "@/lib/models/project";

export type EndLine = "headline" | "details";

export interface LinePlace {
  x: number;
  y: number;
  size: number;
}

export type EndLayout = Partial<Record<EndLine, LinePlace>>;

export function clampPlace(p: LinePlace): LinePlace {
  const x = Number.isFinite(p.x) ? Math.min(0.92, Math.max(0.08, p.x)) : 0.5;
  const y = Number.isFinite(p.y) ? Math.min(0.92, Math.max(0.08, p.y)) : 0.5;
  const size = Number.isFinite(p.size) ? Math.min(2, Math.max(0.5, p.size)) : 1;
  return { x, y, size };
}

export function parseEndLayout(value: unknown): EndLayout {
  if (!value || typeof value !== "object") return {};
  const obj = value as Record<string, unknown>;
  const result: EndLayout = {};
  for (const key of ["headline", "details"] as EndLine[]) {
    const entry = obj[key];
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    if (typeof e.x === "number" && typeof e.y === "number" && typeof e.size === "number") {
      result[key] = clampPlace({ x: e.x, y: e.y, size: e.size });
    }
  }
  return result;
}

export function applyEndLayout(overlays: TextOverlay[], layout?: EndLayout): TextOverlay[] {
  const next = overlays.map((o) => ({ ...o }));
  if (!layout) return next;

  const applyTo = (index: number, place?: LinePlace) => {
    if (index < 0 || index >= next.length || !place) return;
    const o = next[index];
    o.x = place.x;
    o.y = place.y;
    o.fontSize = o.fontSize * place.size;
  };

  applyTo(0, layout.headline);
  applyTo(1, layout.details);

  return next;
}

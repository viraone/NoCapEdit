import type { TextOverlay, VideoProject } from "@/lib/models/project";
import { bannerEnd } from "@/lib/coach/banner";
import { COVER_FONTS, type CoverFont } from "@/lib/coach/coverArt";

export type TitleLook = "white" | "black" | "yellow" | "none";

export const TITLE_LOOKS: { id: TitleLook; label: string; color: string; background: string | null }[] = [
  { id: "white", label: "White box", color: "#111111", background: "#ffffff" },
  { id: "black", label: "Black box", color: "#ffffff", background: "#000000" },
  { id: "yellow", label: "Yellow", color: "#111111", background: "#facc15" },
  { id: "none", label: "No box", color: "#ffffff", background: null },
];

function hexEq(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b;
  return a.toLowerCase() === b.toLowerCase();
}

export function applyLook(overlay: TextOverlay, look: TitleLook): void {
  const def = TITLE_LOOKS.find((l) => l.id === look);
  if (!def) return;
  overlay.color = def.color;
  overlay.background = def.background;
  delete overlay.wordStyle;
  delete overlay.uppercase;
}

export function lookOf(overlay: TextOverlay): TitleLook | null {
  if (overlay.wordStyle) return null;
  const match = TITLE_LOOKS.find((l) => hexEq(l.color, overlay.color) && hexEq(l.background, overlay.background));
  return match ? match.id : null;
}

export function applyDefaultTitleStyle(o: TextOverlay): void {
  o.fontFamily = "montserrat";
  delete o.wordFont;
  o.color = "#ffffff";
  o.background = null;
  o.wordStyle = "shadow-hard-white";
  o.uppercase = true;
}

export type TitleSpot = "top" | "middle" | "bottom";

export const TITLE_SPOT_Y: Record<TitleSpot, number> = { top: 0.19, middle: 0.32, bottom: 0.62 };

export function applySpot(overlay: TextOverlay, spot: TitleSpot): void {
  overlay.y = TITLE_SPOT_Y[spot];
  overlay.x = 0.5;
  if (overlay.track) delete overlay.track;
}

export function spotOf(overlay: TextOverlay): TitleSpot | null {
  if (Math.abs(overlay.x - 0.5) >= 0.005) return null;
  const match = (Object.keys(TITLE_SPOT_Y) as TitleSpot[]).find((s) => Math.abs(TITLE_SPOT_Y[s] - overlay.y) < 0.005);
  return match ?? null;
}

export function stepSize(overlay: TextOverlay, direction: 1 | -1): void {
  const next = overlay.fontSize + direction * 0.004;
  const clamped = Math.min(0.09, Math.max(0.026, next));
  overlay.fontSize = Math.round(clamped * 10000) / 10000;
}

export function setWholeVideo(overlay: TextOverlay, duration: number, whole: boolean): void {
  overlay.start = 0;
  overlay.end = bannerEnd(duration, whole);
}

export function showsOf(overlay: TextOverlay, duration: number): "first" | "whole" | null {
  if (overlay.start <= 0.05 && overlay.end >= duration - 0.05) return "whole";
  if (overlay.start <= 0.05 && Math.abs(overlay.end - Math.min(5, duration)) <= 0.05) return "first";
  return null;
}

export function titleBySelection(project: VideoProject, selection: { kind: string; id: string } | null): TextOverlay | null {
  if (!selection || selection.kind !== "overlay") return null;
  const overlay = project.overlays.find((o) => o.id === selection.id);
  if (!overlay || overlay.kind !== "text" || overlay.variant !== "title") return null;
  return overlay;
}

export function applyTitleFont(overlay: TextOverlay, font: CoverFont): void {
  const def = COVER_FONTS[font];
  if (def.key) {
    overlay.fontFamily = def.key;
    delete overlay.wordFont;
  } else {
    overlay.wordFont = font;
  }
}

export function titleFontOf(overlay: TextOverlay): CoverFont | null {
  if (overlay.wordFont) return overlay.wordFont;
  const match = (Object.keys(COVER_FONTS) as CoverFont[]).find((f) => COVER_FONTS[f].key === overlay.fontFamily);
  return match ?? null;
}

export function setTitleSize(overlay: TextOverlay, size: number): void {
  overlay.fontSize = Math.min(0.09, Math.max(0.026, size));
}

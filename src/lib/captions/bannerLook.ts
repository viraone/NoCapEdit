import type { TextOverlay } from "@/lib/models/project";

export const STICKER_YELLOW = "#facc15";
export const STICKER_INK = "#111111";
export const BAR_RED = "#ef4444";
export const TAG_MAX = 24;

export function stickerLook(o: TextOverlay): void {
  o.boxLook = "sticker";
  o.background = STICKER_YELLOW;
  o.color = STICKER_INK;
  o.fontFamily = "montserrat";
  o.bold = true;
  o.italic = false;
  o.uppercase = true;
  o.align = "center";
  o.rotation = -3;
  o.maxWidth = 0.8;
  if (o.fontSize < 0.036) {
    o.fontSize = 0.036;
  }
  delete o.wordStyle;
  delete o.wordFont;
}

export function barLook(o: TextOverlay): void {
  delete o.boxLook;
  o.background = BAR_RED;
  o.color = "#ffffff";
  o.fontFamily = "inter";
  o.bold = true;
  o.italic = false;
  o.uppercase = false;
  o.rotation = 0;
  o.maxWidth = 1;
}

export function bannerLookOf(o: TextOverlay): "sticker" | "bar" {
  return o.boxLook === "sticker" ? "sticker" : "bar";
}

export function cleanTag(raw: string): string {
  const collapsed = raw.trim().replace(/\s+/g, " ");
  return collapsed.slice(0, TAG_MAX).trim();
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StickerParts {
  radius: number;
  shadow: Box;
  tagFontPx: number;
  tagBox: Box | null;
  tagRadius: number;
}

export function stickerParts(bounds: Box, fontPx: number, tagWidth: number | null): StickerParts {
  const radius = fontPx * 0.18;
  const shadow: Box = {
    x: bounds.x + fontPx * 0.13,
    y: bounds.y + fontPx * 0.13,
    w: bounds.w,
    h: bounds.h,
  };
  const tagFontPx = Math.max(8, Math.round(fontPx * 0.44));
  const tagRadius = tagFontPx * 0.3;
  let tagBox: Box | null = null;
  if (tagWidth !== null && tagWidth > 0) {
    const h = tagFontPx * 1.7;
    const w = tagWidth + tagFontPx * 1.4;
    const x = bounds.x + bounds.w + fontPx * 0.25 - w;
    const y = bounds.y + bounds.h - h * 0.35;
    tagBox = { x, y, w, h };
  }
  return { radius, shadow, tagFontPx, tagBox, tagRadius };
}

export function wrapWords(words: string[], measure: (text: string) => number, maxW: number): string[] {
  if (words.length === 0) {
    return [""];
  }
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? line + " " + word : word;
    if (line !== "" && measure(candidate) > maxW) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  lines.push(line);
  return lines;
}

export function balancedMaxWidth(words: string[], measure: (text: string) => number, maxW: number): number {
  const n = wrapWords(words, measure, maxW).length;
  if (n <= 1) {
    return maxW;
  }
  const candidates: number[] = [];
  for (let i = 0; i < words.length; i++) {
    for (let j = i; j < words.length; j++) {
      const run = words.slice(i, j + 1).join(" ");
      const w = measure(run);
      if (w <= maxW) {
        candidates.push(w);
      }
    }
  }
  candidates.sort((a, b) => a - b);
  for (const c of candidates) {
    if (wrapWords(words, measure, c).length === n) {
      return c;
    }
  }
  return maxW;
}

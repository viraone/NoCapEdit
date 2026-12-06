import type { FontKey, VideoProject } from "@/lib/models/project";

export function coverProject(project: VideoProject): VideoProject {
  return {
    ...project,
    captions: {
      ...project.captions,
      visible: false,
    },
    overlays: project.overlays.filter((o) => o.kind !== "text"),
  };
}

export function coverTimes(duration: number): number[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const count = duration < 4.5 ? Math.max(1, Math.floor(duration * 2)) : 9;
  const times: number[] = [];
  for (let i = 0; i < count; i++) {
    times.push(Math.round(((i + 0.5) * duration / count) * 100) / 100);
  }
  return times;
}

export function wrapTitle(
  text: string,
  measure: (s: string) => number,
  maxWidth: number,
  maxLines = 3,
): string[] {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (!trimmed) return [];
  const words = trimmed.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    if (current === "") {
      current = word;
    } else {
      const test = current + " " + word;
      if (measure(test) <= maxWidth) {
        current = test;
      } else {
        lines.push(current);
        current = word;
      }
    }
  }
  if (current !== "") {
    lines.push(current);
  }

  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines - 1);
    const rest = lines.slice(maxLines - 1).join(" ");
    kept.push(rest);
    return kept;
  }

  return lines;
}

export const COVER_TITLE_Y = 0.68;

export const COVER_SIZE_MIN = 0.4;
export const COVER_SIZE_MAX = 1;

export function clampCoverSize(n: number): number {
  if (!Number.isFinite(n)) return 1;
  const clamped = Math.max(COVER_SIZE_MIN, Math.min(COVER_SIZE_MAX, n));
  return Math.round(clamped * 100) / 100;
}

export interface CoverPos { x: number; y: number }

export type CoverSpot = "top" | "middle" | "low";

export const COVER_SPOT_Y: Record<CoverSpot, number> = {
  top: 0.25,
  middle: 0.5,
  low: 0.68,
};

export function effectiveCoverPos(spot: CoverSpot, pos: CoverPos | null): CoverPos {
  return pos ?? { x: 0.5, y: COVER_SPOT_Y[spot] };
}

export function clampCoverPos(
  pos: CoverPos,
  block: { width: number; height: number },
  canvas: { width: number; height: number },
): CoverPos {
  const margin = canvas.width * 0.02;

  const minX = margin + block.width / 2;
  const maxX = canvas.width - margin - block.width / 2;
  let cx: number;
  if (minX > maxX) {
    cx = canvas.width / 2;
  } else {
    cx = Math.max(minX, Math.min(maxX, pos.x * canvas.width));
  }

  const minY = margin + block.height / 2;
  const maxY = canvas.height - margin - block.height / 2;
  let cy: number;
  if (minY > maxY) {
    cy = canvas.height / 2;
  } else {
    cy = Math.max(minY, Math.min(maxY, pos.y * canvas.height));
  }

  return { x: cx / canvas.width, y: cy / canvas.height };
}

export function snapCoverPos(pos: CoverPos): CoverPos {
  let x = Math.max(0, Math.min(1, pos.x));
  const y = Math.max(0, Math.min(1, pos.y));
  if (Math.abs(x - 0.5) < 0.02) x = 0.5;
  return { x, y };
}

export type CoverStyle =
  | "white"
  | "yellow"
  | "cyan"
  | "green"
  | "orange"
  | "pink"
  | "red"
  | "black"
  | "outline-white"
  | "outline-yellow"
  | "outline-cyan"
  | "outline-pink"
  | "glow-pink"
  | "glow-cyan"
  | "glow-green"
  | "glow-yellow"
  | "glow-white"
  | "grad-sunset"
  | "grad-fire"
  | "grad-ocean"
  | "grad-gold"
  | "grad-candy"
  | "grad-rainbow"
  | "shadow-hard-white"
  | "shadow-hard-yellow"
  | "shadow-hard-pink"
  | "shadow-hard-blue"
  | "shadow-soft"
  | "shadow-long"
  | "3d-red"
  | "3d-yellow"
  | "3d-blue"
  | "3d-pink"
  | "3d-green"
  | "3d-black"
  | "white-box"
  | "black-box"
  | "red-box"
  | "yellow-box"
  | "blue-box"
  | "green-box"
  | "pink-box"
  | "purple-box";

/** Fonts the cover tool bundles itself, outside the editor's font list. */
export type CoverOnlyFont = "anton" | "oswald" | "archivo" | "spartan" | "poppins" | "luckiest";

export type CoverFont =
  | "montserrat"
  | "anton"
  | "oswald"
  | "archivo"
  | "spartan"
  | "poppins"
  | "bebas"
  | "bangers"
  | "luckiest"
  | "inter"
  | "grotesk"
  | "playfair"
  | "marker"
  | "courier";

export const DEFAULT_COVER_STYLE: CoverStyle = "white";
export const DEFAULT_COVER_FONT: CoverFont = "montserrat";

export interface CoverStyleDef {
  label: string;
  /** Colour of the letters. */
  fill: string;
  /** Outline colour; null for the box styles, which have no outline. */
  stroke: string | null;
  /** Fill of the rounded box behind each line; null for the plain styles. */
  box: string | null;
  /** The soft drop shadow of today's cover look. */
  shadow: boolean;
  /** A glow colour for the glow styles. */
  glow?: string;
  /** Gradient stops from the top of the words to the bottom, for the gradient styles. */
  gradient?: readonly string[];
  /** Outline only, no fill. */
  hollow?: boolean;
  /** A solid or soft copy of the words behind them. dx, dy and blur are fractions of the font size. */
  dropFx?: { color: string; dx: number; dy: number; blur: number };
  /** The words pushed back as a block. `depth` is a fraction of the font size, direction down and to the right. */
  extrude?: { color: string; depth: number };
}

/** The styles in the order the buttons show them: eight text, four outline, five glow, six gradient, six shadow, six 3D, eight box styles; 43 in all. */
export const COVER_STYLE_KEYS: readonly CoverStyle[] = [
  "white",
  "yellow",
  "cyan",
  "green",
  "orange",
  "pink",
  "red",
  "black",
  "outline-white",
  "outline-yellow",
  "outline-cyan",
  "outline-pink",
  "glow-pink",
  "glow-cyan",
  "glow-green",
  "glow-yellow",
  "glow-white",
  "grad-sunset",
  "grad-fire",
  "grad-ocean",
  "grad-gold",
  "grad-candy",
  "grad-rainbow",
  "shadow-hard-white",
  "shadow-hard-yellow",
  "shadow-hard-pink",
  "shadow-hard-blue",
  "shadow-soft",
  "shadow-long",
  "3d-red",
  "3d-yellow",
  "3d-blue",
  "3d-pink",
  "3d-green",
  "3d-black",
  "white-box",
  "black-box",
  "red-box",
  "yellow-box",
  "blue-box",
  "green-box",
  "pink-box",
  "purple-box",
];

export const COVER_STYLES: Record<CoverStyle, CoverStyleDef> = {
  white: { label: "White", fill: "white", stroke: "black", box: null, shadow: true },
  yellow: { label: "Yellow", fill: "#ffe600", stroke: "black", box: null, shadow: true },
  cyan: { label: "Cyan", fill: "#22d3ee", stroke: "black", box: null, shadow: true },
  green: { label: "Green", fill: "#4ade80", stroke: "black", box: null, shadow: true },
  orange: { label: "Orange", fill: "#fb923c", stroke: "black", box: null, shadow: true },
  pink: { label: "Pink", fill: "#f472b6", stroke: "black", box: null, shadow: true },
  red: { label: "Red", fill: "#ef4444", stroke: "white", box: null, shadow: true },
  black: { label: "Black", fill: "#111111", stroke: "white", box: null, shadow: true },
  "white-box": { label: "White box", fill: "#111111", stroke: null, box: "white", shadow: true },
  "black-box": { label: "Black box", fill: "white", stroke: null, box: "black", shadow: true },
  "red-box": { label: "Red box", fill: "white", stroke: null, box: "#dc2626", shadow: true },
  "yellow-box": { label: "Yellow box", fill: "#111111", stroke: null, box: "#ffe600", shadow: true },
  "blue-box": { label: "Blue box", fill: "white", stroke: null, box: "#2563eb", shadow: true },
  "green-box": { label: "Green box", fill: "white", stroke: null, box: "#16a34a", shadow: true },
  "pink-box": { label: "Pink box", fill: "white", stroke: null, box: "#db2777", shadow: true },
  "purple-box": { label: "Purple box", fill: "white", stroke: null, box: "#7c3aed", shadow: true },
  "outline-white": { label: "Outline white", fill: "transparent", stroke: "#ffffff", box: null, shadow: true, hollow: true },
  "outline-yellow": { label: "Outline yellow", fill: "transparent", stroke: "#ffe600", box: null, shadow: true, hollow: true },
  "outline-cyan": { label: "Outline cyan", fill: "transparent", stroke: "#22d3ee", box: null, shadow: true, hollow: true },
  "outline-pink": { label: "Outline pink", fill: "transparent", stroke: "#f472b6", box: null, shadow: true, hollow: true },
  "glow-pink": { label: "Glow pink", fill: "#fff0fb", stroke: "rgba(0,0,0,0.55)", box: null, shadow: false, glow: "#ff2bd6" },
  "glow-cyan": { label: "Glow cyan", fill: "#e6fcff", stroke: "rgba(0,0,0,0.55)", box: null, shadow: false, glow: "#00e5ff" },
  "glow-green": { label: "Glow green", fill: "#eaffe6", stroke: "rgba(0,0,0,0.55)", box: null, shadow: false, glow: "#39ff14" },
  "glow-yellow": { label: "Glow yellow", fill: "#fffbe0", stroke: "rgba(0,0,0,0.55)", box: null, shadow: false, glow: "#ffe600" },
  "glow-white": { label: "Glow white", fill: "#ffffff", stroke: "rgba(0,0,0,0.55)", box: null, shadow: false, glow: "#ffffff" },
  "grad-sunset": { label: "Sunset", fill: "#ff7a00", stroke: "black", box: null, shadow: true, gradient: ["#ffe600", "#ff7a00", "#ff2d55"] },
  "grad-fire": { label: "Fire", fill: "#ff6a00", stroke: "black", box: null, shadow: true, gradient: ["#fff200", "#ff6a00", "#e60000"] },
  "grad-ocean": { label: "Ocean", fill: "#38bdf8", stroke: "black", box: null, shadow: true, gradient: ["#7df9ff", "#2563eb"] },
  "grad-gold": { label: "Gold", fill: "#f5b800", stroke: "black", box: null, shadow: true, gradient: ["#fff3b0", "#f5b800", "#b8860b"] },
  "grad-candy": { label: "Candy", fill: "#e879f9", stroke: "black", box: null, shadow: true, gradient: ["#ff9a9e", "#e879f9", "#7c3aed"] },
  "grad-rainbow": { label: "Rainbow", fill: "#22c55e", stroke: "black", box: null, shadow: true, gradient: ["#ef4444", "#ffe600", "#22c55e", "#3b82f6", "#a855f7"] },
  "shadow-hard-white": { label: "Shadow white", fill: "#ffffff", stroke: "black", box: null, shadow: false, dropFx: { color: "#000000", dx: 0.1, dy: 0.1, blur: 0 } },
  "shadow-hard-yellow": { label: "Shadow yellow", fill: "#ffe600", stroke: "black", box: null, shadow: false, dropFx: { color: "#e11d48", dx: 0.1, dy: 0.1, blur: 0 } },
  "shadow-hard-pink": { label: "Shadow pink", fill: "#ffffff", stroke: "black", box: null, shadow: false, dropFx: { color: "#ec4899", dx: 0.1, dy: 0.1, blur: 0 } },
  "shadow-hard-blue": { label: "Shadow blue", fill: "#ffffff", stroke: "black", box: null, shadow: false, dropFx: { color: "#2563eb", dx: 0.1, dy: 0.1, blur: 0 } },
  "shadow-soft": { label: "Soft shadow", fill: "#ffffff", stroke: "black", box: null, shadow: false, dropFx: { color: "rgba(0,0,0,0.85)", dx: 0, dy: 0.1, blur: 0.28 } },
  "shadow-long": { label: "Long shadow", fill: "#ffffff", stroke: "black", box: null, shadow: false, dropFx: { color: "#000000", dx: 0.26, dy: 0.26, blur: 0.05 } },
  "3d-red": { label: "3D red", fill: "#ffffff", stroke: "black", box: null, shadow: false, extrude: { color: "#dc2626", depth: 0.22 } },
  "3d-yellow": { label: "3D yellow", fill: "#ffe600", stroke: "black", box: null, shadow: false, extrude: { color: "#b45309", depth: 0.22 } },
  "3d-blue": { label: "3D blue", fill: "#ffffff", stroke: "black", box: null, shadow: false, extrude: { color: "#1d4ed8", depth: 0.22 } },
  "3d-pink": { label: "3D pink", fill: "#ffffff", stroke: "black", box: null, shadow: false, extrude: { color: "#db2777", depth: 0.22 } },
  "3d-green": { label: "3D green", fill: "#ffffff", stroke: "black", box: null, shadow: false, extrude: { color: "#15803d", depth: 0.22 } },
  "3d-black": { label: "3D black", fill: "#fde047", stroke: "black", box: null, shadow: false, extrude: { color: "#111827", depth: 0.28 } },
};

export interface CoverFontDef {
  label: string;
  /** The key src/lib/captions/fonts.ts knows this font by; absent for cover-only fonts. */
  key?: FontKey;
  /** A weight the font really ships; Bebas Neue and Bangers only have 400. */
  weight: number;
}

/** The fonts in the order the buttons show them, the default first. */
export const COVER_FONT_KEYS: readonly CoverFont[] = [
  "montserrat",
  "anton",
  "oswald",
  "archivo",
  "spartan",
  "poppins",
  "bebas",
  "bangers",
  "luckiest",
  "inter",
  "grotesk",
  "playfair",
  "marker",
  "courier",
];

export const COVER_FONTS: Record<CoverFont, CoverFontDef> = {
  montserrat: { label: "Montserrat", key: "montserrat", weight: 900 },
  anton: { label: "Anton", weight: 400 },
  oswald: { label: "Oswald", weight: 700 },
  archivo: { label: "Archivo Black", weight: 400 },
  spartan: { label: "League Spartan", weight: 900 },
  poppins: { label: "Poppins", weight: 900 },
  bebas: { label: "Bebas", key: "bebas", weight: 400 },
  bangers: { label: "Bangers", key: "bangers", weight: 400 },
  luckiest: { label: "Luckiest Guy", weight: 400 },
  inter: { label: "Inter", key: "inter", weight: 900 },
  grotesk: { label: "Grotesk", key: "grotesk", weight: 700 },
  playfair: { label: "Playfair", key: "playfair", weight: 900 },
  marker: { label: "Marker", key: "marker", weight: 400 },
  courier: { label: "Courier", key: "courier", weight: 700 },
};

/** Stacks used until src/lib/coach/coverFonts.ts registers the next/font families. */
const COVER_ONLY_FALLBACKS: Record<CoverOnlyFont, string> = {
  anton: "Anton, Impact, sans-serif",
  oswald: "Oswald, 'Arial Narrow', sans-serif",
  archivo: "'Archivo Black', 'Arial Black', sans-serif",
  spartan: "'League Spartan', system-ui, sans-serif",
  poppins: "Poppins, system-ui, sans-serif",
  luckiest: "'Luckiest Guy', Impact, sans-serif",
};

let coverOnlyFamilies: Partial<Record<CoverOnlyFont, string>> = {};

/** Called once by src/lib/coach/coverFonts.ts with the font-family strings from next/font. */
export function registerCoverFontFamilies(map: Partial<Record<CoverOnlyFont, string>>): void {
  coverOnlyFamilies = { ...coverOnlyFamilies, ...map };
}

/** The family stack for a cover-only font; null for the editor's fonts. */
export function coverOnlyFontFamily(font: CoverFont): string | null {
  const def = COVER_FONTS[font] ?? COVER_FONTS[DEFAULT_COVER_FONT];
  if (def.key) return null;
  const only = font as CoverOnlyFont;
  return coverOnlyFamilies[only] ?? COVER_ONLY_FALLBACKS[only] ?? "sans-serif";
}

const COVER_STYLE_KEY = "reelflow.cover.style";
const COVER_FONT_KEY = "reelflow.cover.font";

function isCoverStyle(value: string): value is CoverStyle {
  return Object.prototype.hasOwnProperty.call(COVER_STYLES, value);
}

function isCoverFont(value: string): value is CoverFont {
  return Object.prototype.hasOwnProperty.call(COVER_FONTS, value);
}

/** A stored style; null, a bad value or a typo gives White. */
export function parseCoverStyle(value: string | null | undefined): CoverStyle {
  if (typeof value !== "string" || !isCoverStyle(value)) return DEFAULT_COVER_STYLE;
  return value;
}

/** A stored font; null, a bad value or a typo gives Montserrat. */
export function parseCoverFont(value: string | null | undefined): CoverFont {
  if (typeof value !== "string" || !isCoverFont(value)) return DEFAULT_COVER_FONT;
  return value;
}

/** The remembered style; missing or broken localStorage gives White. */
export function loadCoverStyle(): CoverStyle {
  try {
    return parseCoverStyle(localStorage.getItem(COVER_STYLE_KEY));
  } catch {
    return DEFAULT_COVER_STYLE;
  }
}

export function saveCoverStyle(style: CoverStyle): void {
  try {
    localStorage.setItem(COVER_STYLE_KEY, style);
  } catch {
    // No storage (or it is full): the look just is not remembered.
  }
}

/** The remembered font; missing or broken localStorage gives Montserrat. */
export function loadCoverFont(): CoverFont {
  try {
    return parseCoverFont(localStorage.getItem(COVER_FONT_KEY));
  } catch {
    return DEFAULT_COVER_FONT;
  }
}

export function saveCoverFont(font: CoverFont): void {
  try {
    localStorage.setItem(COVER_FONT_KEY, font);
  } catch {
    // No storage (or it is full): the look just is not remembered.
  }
}

/** How much of the font size sits between a line's letters and its box edge. */
export interface CoverBoxPad {
  x: number;
  y: number;
}

/** Space between two stacked line boxes, as a fraction of the font size. */
export const COVER_BOX_GAP = 0.14;

/** Padding of the box styles; the plain styles have none. */
export function coverBoxPad(style: CoverStyle): CoverBoxPad {
  return COVER_STYLES[style].box === null ? { x: 0, y: 0 } : { x: 0.28, y: 0.14 };
}

/** Height of the rounded box behind one line, in pixels; 0 for the plain styles. */
export function coverBoxHeight(fontSize: number, style: CoverStyle): number {
  const { y } = coverBoxPad(style);
  return y > 0 ? fontSize * (1 + y * 2) : 0;
}

/**
 * Distance between the middles of two stacked lines, in pixels. A box line gets a
 * box plus a gap, so the boxes of neighbouring lines never sit on each other's letters.
 */
export function coverLineHeight(fontSize: number, style: CoverStyle): number {
  const box = coverBoxHeight(fontSize, style);
  return box > 0 ? box + fontSize * COVER_BOX_GAP : fontSize;
}

export function coverLayout(
  title: string,
  measureAt: (line: string, fontSize: number) => number,
  canvasWidth: number,
  fit: { padX?: number } = {},
): { lines: string[]; fontSize: number } {
  const trimmed = title.trim().replace(/\s+/g, " ");
  if (!trimmed) return { lines: [], fontSize: 0 };

  const padX = fit.padX ?? 0;
  const maxFontSize = canvasWidth * 0.19;
  const maxLineWidth = canvasWidth * 0.86;
  const words = trimmed.toUpperCase().split(" ");

  // Every way the title can sit on one, two or three lines, and never more.
  const candidates: string[][] = [[words.join(" ")]];
  for (let i = 1; i < words.length; i++) {
    candidates.push([words.slice(0, i).join(" "), words.slice(i).join(" ")]);
  }
  for (let i = 1; i < words.length - 1; i++) {
    for (let j = i + 1; j < words.length; j++) {
      candidates.push([
        words.slice(0, i).join(" "),
        words.slice(i, j).join(" "),
        words.slice(j).join(" "),
      ]);
    }
  }

  let best: { lines: string[]; fontSize: number } | null = null;

  for (const lines of candidates) {
    let widestAtMax = 0;
    for (const line of lines) {
      // The box's padding grows with the font, so it counts towards the line width.
      widestAtMax = Math.max(widestAtMax, measureAt(line, maxFontSize) + maxFontSize * padX * 2);
    }
    const fontSize = widestAtMax <= maxLineWidth
      ? maxFontSize
      : maxFontSize * (maxLineWidth / widestAtMax);

    if (
      best === null ||
      fontSize > best.fontSize ||
      (fontSize === best.fontSize &&
        (lines.length < best.lines.length ||
          (lines.length === best.lines.length &&
            Math.max(...lines.map((l) => l.length)) <
              Math.max(...best.lines.map((l) => l.length)))))
    ) {
      best = { lines, fontSize };
    }
  }

  return best ?? { lines: [], fontSize: 0 };
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

export async function drawCover(
  jpeg: string,
  title: string,
  spot: CoverSpot = "low",
  style: CoverStyle = DEFAULT_COVER_STYLE,
  font: CoverFont = DEFAULT_COVER_FONT,
  pos: CoverPos | null = null,
  size: number = 1,
): Promise<Blob> {
  const styleDef = COVER_STYLES[style] ?? COVER_STYLES[DEFAULT_COVER_STYLE];
  const fontDef = COVER_FONTS[font] ?? COVER_FONTS[DEFAULT_COVER_FONT];

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Could not get canvas context"));
        return;
      }
      ctx.drawImage(img, 0, 0);

      const trimmed = title.trim();
      if (trimmed) {
        let fontStack = "sans-serif";
        try {
          if (fontDef.key) {
            const { ensureFontsLoaded, fontFamily } = await import("@/lib/captions/fonts");
            await ensureFontsLoaded();
            fontStack = fontFamily(fontDef.key);
          } else {
            fontStack = coverOnlyFontFamily(font) ?? "sans-serif";
          }
        } catch {
          fontStack = "sans-serif";
        }
        // Load the exact face at its real weight before anything is measured or drawn,
        // so a newly picked font never lays out in its fallback.
        try {
          await document.fonts.load(`${fontDef.weight} 24px ${fontStack}`);
          await document.fonts.ready;
        } catch {
          // A face the browser will not load just leaves the fallback in use.
        }

        const pad = coverBoxPad(style);
        const measureAt = (line: string, fontSize: number) => {
          ctx.font = `${fontDef.weight} ${fontSize}px ${fontStack}`;
          return ctx.measureText(line).width;
        };

        const { lines, fontSize: layoutFontSize } = coverLayout(trimmed, measureAt, canvas.width, { padX: pad.x });
        if (lines.length === 0) {
          canvas.toBlob(
            (blob) => {
              if (blob) resolve(blob);
              else reject(new Error("Failed to create blob"));
            },
            "image/jpeg",
            0.92,
          );
          return;
        }

        const fontSize = layoutFontSize * clampCoverSize(size);
        const lineHeight = coverLineHeight(fontSize, style);
        const blockHeight = lines.length * lineHeight;

        let centerX = canvas.width / 2;
        let centerY = canvas.height * COVER_SPOT_Y[spot];

        if (pos !== null) {
          let widest = 0;
          for (const line of lines) {
            widest = Math.max(widest, measureAt(line, fontSize) + pad.x * 2 * fontSize);
          }
          const clamped = clampCoverPos(pos, { width: widest, height: blockHeight }, { width: canvas.width, height: canvas.height });
          centerX = clamped.x * canvas.width;
          centerY = clamped.y * canvas.height;
        }

        const startY = centerY - blockHeight / 2 + lineHeight / 2;

        ctx.font = `${fontDef.weight} ${fontSize}px ${fontStack}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        if (styleDef.box !== null) {
          const boxHeight = coverBoxHeight(fontSize, style);
          const radius = fontSize * 0.22;
          ctx.fillStyle = styleDef.box;
          if (styleDef.shadow) {
            ctx.shadowColor = "rgba(0,0,0,0.6)";
            ctx.shadowBlur = fontSize * 0.14;
            ctx.shadowOffsetY = fontSize * 0.07;
          }

          // Every box first, then every word: a shadow can never sit on a letter.
          lines.forEach((line, i) => {
            const width = measureAt(line, fontSize) + pad.x * 2 * fontSize;
            const y = startY + i * lineHeight;
            roundedRect(ctx, centerX - width / 2, y - boxHeight / 2, width, boxHeight, radius);
            ctx.fill();
          });

          ctx.shadowColor = "transparent";
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;

          ctx.fillStyle = styleDef.fill;
          lines.forEach((line, i) => {
            ctx.fillText(line, centerX, startY + i * lineHeight);
          });
        } else if (styleDef.hollow) {
          ctx.lineJoin = "round";
          ctx.lineWidth = fontSize * 0.07;
          ctx.strokeStyle = styleDef.stroke ?? "black";

          lines.forEach((line, i) => {
            const y = startY + i * lineHeight;
            if (styleDef.shadow) {
              ctx.shadowColor = "rgba(0,0,0,0.6)";
              ctx.shadowBlur = fontSize * 0.14;
              ctx.shadowOffsetY = fontSize * 0.07;
            }
            ctx.strokeText(line, centerX, y);
          });

          ctx.shadowColor = "transparent";
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;
        } else if (styleDef.glow) {
          const glowColor = styleDef.glow;

          // Glow pass 1: shadowBlur = fontSize * 0.5
          ctx.shadowColor = glowColor;
          ctx.shadowBlur = fontSize * 0.5;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 0;
          ctx.fillStyle = glowColor;
          lines.forEach((line, i) => {
            ctx.fillText(line, centerX, startY + i * lineHeight);
          });

          // Glow pass 2: shadowBlur = fontSize * 0.25
          ctx.shadowBlur = fontSize * 0.25;
          lines.forEach((line, i) => {
            ctx.fillText(line, centerX, startY + i * lineHeight);
          });

          // Reset shadow
          ctx.shadowColor = "transparent";
          ctx.shadowBlur = 0;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 0;

          // Thin outline
          ctx.lineJoin = "round";
          ctx.lineWidth = fontSize * 0.05;
          ctx.strokeStyle = styleDef.stroke ?? "black";
          lines.forEach((line, i) => {
            ctx.strokeText(line, centerX, startY + i * lineHeight);
          });

          // Crisp fill
          ctx.fillStyle = styleDef.fill;
          lines.forEach((line, i) => {
            ctx.fillText(line, centerX, startY + i * lineHeight);
          });
        } else if (styleDef.gradient && styleDef.gradient.length >= 2) {
          const top = centerY - blockHeight / 2;
          const bottom = centerY + blockHeight / 2;
          const grad = ctx.createLinearGradient(0, top, 0, bottom);
          const n = styleDef.gradient.length;
          styleDef.gradient.forEach((color, i) => {
            grad.addColorStop(i / (n - 1), color);
          });

          ctx.lineJoin = "round";
          ctx.lineWidth = fontSize * 0.16;
          ctx.strokeStyle = styleDef.stroke ?? "black";
          ctx.fillStyle = grad;

          lines.forEach((line, i) => {
            const y = startY + i * lineHeight;
            ctx.shadowColor = "rgba(0,0,0,0.6)";
            ctx.shadowBlur = fontSize * 0.14;
            ctx.shadowOffsetY = fontSize * 0.07;
            ctx.strokeText(line, centerX, y);
          });

          ctx.shadowColor = "transparent";
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;

          lines.forEach((line, i) => {
            ctx.fillText(line, centerX, startY + i * lineHeight);
          });
        } else if (styleDef.dropFx) {
          const fx = styleDef.dropFx;
          const fs = fontSize;

          // Shadow copy pass
          ctx.lineJoin = "round";
          ctx.lineWidth = fs * 0.16;
          ctx.strokeStyle = fx.color;
          ctx.fillStyle = fx.color;
          if (fx.blur > 0) {
            ctx.shadowColor = fx.color;
            ctx.shadowBlur = fs * fx.blur;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 0;
          } else {
            ctx.shadowColor = "transparent";
            ctx.shadowBlur = 0;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 0;
          }
          lines.forEach((line, i) => {
            const y = startY + i * lineHeight;
            ctx.strokeText(line, centerX + fs * fx.dx, y + fs * fx.dy);
          });
          lines.forEach((line, i) => {
            const y = startY + i * lineHeight;
            ctx.fillText(line, centerX + fs * fx.dx, y + fs * fx.dy);
          });

          // Reset shadow
          ctx.shadowColor = "transparent";
          ctx.shadowBlur = 0;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 0;

          // Face pass
          ctx.lineJoin = "round";
          ctx.lineWidth = fs * 0.16;
          ctx.strokeStyle = styleDef.stroke ?? "black";
          lines.forEach((line, i) => {
            const y = startY + i * lineHeight;
            ctx.strokeText(line, centerX, y);
          });
          ctx.fillStyle = styleDef.fill;
          lines.forEach((line, i) => {
            const y = startY + i * lineHeight;
            ctx.fillText(line, centerX, y);
          });
        } else if (styleDef.extrude) {
          const ex = styleDef.extrude;
          const fs = fontSize;
          const steps = 28;
          const total = fs * ex.depth;

          // Extrude pass
          ctx.lineJoin = "round";
          ctx.lineWidth = fs * 0.16;
          ctx.strokeStyle = ex.color;
          ctx.fillStyle = ex.color;
          for (let s = steps; s >= 1; s--) {
            const offset = total * s / steps;
            if (s === steps) {
              ctx.shadowColor = "rgba(0,0,0,0.6)";
              ctx.shadowBlur = fs * 0.14;
              ctx.shadowOffsetY = fs * 0.07;
            } else {
              ctx.shadowColor = "transparent";
              ctx.shadowBlur = 0;
              ctx.shadowOffsetY = 0;
            }
            lines.forEach((line, i) => {
              const y = startY + i * lineHeight;
              ctx.strokeText(line, centerX + offset, y + offset);
            });
            lines.forEach((line, i) => {
              const y = startY + i * lineHeight;
              ctx.fillText(line, centerX + offset, y + offset);
            });
          }

          // Reset shadow
          ctx.shadowColor = "transparent";
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;

          // Face pass
          ctx.lineJoin = "round";
          ctx.lineWidth = fs * 0.16;
          ctx.strokeStyle = styleDef.stroke ?? "black";
          lines.forEach((line, i) => {
            const y = startY + i * lineHeight;
            ctx.strokeText(line, centerX, y);
          });
          ctx.fillStyle = styleDef.fill;
          lines.forEach((line, i) => {
            const y = startY + i * lineHeight;
            ctx.fillText(line, centerX, y);
          });
        } else {
          ctx.lineJoin = "round";
          ctx.lineWidth = fontSize * 0.16;
          ctx.strokeStyle = styleDef.stroke ?? "black";
          ctx.fillStyle = styleDef.fill;

          lines.forEach((line, i) => {
            const y = startY + i * lineHeight;
            ctx.shadowColor = "rgba(0,0,0,0.6)";
            ctx.shadowBlur = fontSize * 0.14;
            ctx.shadowOffsetY = fontSize * 0.07;
            ctx.strokeText(line, centerX, y);
          });

          ctx.shadowColor = "transparent";
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;

          lines.forEach((line, i) => {
            ctx.fillText(line, centerX, startY + i * lineHeight);
          });
        }
      }

      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("Failed to create blob"));
        },
        "image/jpeg",
        0.92,
      );
    };
    img.onerror = () => reject(new Error("Image load failed"));
    img.src = jpeg;
  });
}

import type { VideoProject } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";
import { grabFrames } from "@/lib/coach/grabFrames";

export const SHEET_NOTE =
  "\nThe picture attached to this message is a sheet of frames taken from THIS video, in order left to right then top to bottom, each with its time printed in its corner. Look at it to say what can be seen and when. Give times from the labels. Do not describe anything that is not in a frame.\n";

const LOOK_PATTERNS: RegExp[] = [
  /\blook\s+at\s+(the|my|this)?\s*(video|clip|footage|picture|image)\b/i,
  /\bwatch\s+(the|my|this)?\s*(video|clip|footage)\b/i,
  /\bcan\s+you\s+see\s+(the|my|this)?\s*(video|clip|it|footage)\b/i,
  /\bwhat(?:'s| is)\s+in\s+(the|my|this)?\s*(video|clip|footage)\b/i,
  /\bwhat\s+is\s+on\s+screen\b/i,
  /\bwhat\s+do\s+you\s+see\b/i,
  /\bwhat\s+can\s+you\s+see\b/i,
  /\bdescribe\s+(the|my|this)?\s*(video|clip|picture|image|what happens)\b/i,
  /\bwhere\s+does\s+.*\s+(show up|appear)\b/i,
  /\bwhen\s+is\s+.*\s+(on screen|visible|shown)\b/i,
  /\bfind\s+the\s+(shot|part|scene)\s+where\s+you\s+can\s+see\b/i,
  /\bwhich\s+part\s+shows\b/i,
  /\bis\s+my\s+face\s+visible\b/i,
];

const FALSE_PATTERNS: RegExp[] = [
  /\bwhat\s+is\s+this\s+video\s+about\b/i,
  /\bwhen\s+does\s+.*\s+say\b/i,
  /\bcut\s+the\s+part\b/i,
  /\bmake\s+the\s+captions\b/i,
  /\bshow\s+the\s+whole\s+picture\b/i,
  /\bzoom\s+out\b/i,
  /\bput\s+the\s+words\b/i,
  /\badd\s+a\s+picture\b/i,
];

export function asksToLook(text: string): boolean {
  const lower = text.toLowerCase();
  for (const p of FALSE_PATTERNS) {
    if (p.test(lower)) {
      return false;
    }
  }
  for (const p of LOOK_PATTERNS) {
    if (p.test(lower)) {
      return true;
    }
  }
  return false;
}

export function sheetTimes(duration: number, count: number): number[] {
  if (duration <= 0 || count <= 0) {
    return [];
  }
  const slice = duration / count;
  const times: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = slice * i + slice / 2;
    times.push(Math.round(t * 100) / 100);
  }
  return times;
}

export function timeLabel(seconds: number): string {
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  const sStr = s.toString().padStart(2, "0");
  return `${m}:${sStr}`;
}

export function sheetLayout(
  count: number,
  frameWidth: number,
  frameHeight: number,
  maxSide: number,
): {
  width: number;
  height: number;
  cell: { w: number; h: number };
  spots: { x: number; y: number }[];
} {
  const cols = 3;
  const rows = Math.ceil(count / cols);
  let cellW = frameWidth;
  let cellH = frameHeight;
  const totalW = cols * cellW;
  const totalH = rows * cellH;
  const scale = Math.min(maxSide / totalW, maxSide / totalH, 1);
  cellW = Math.floor(cellW * scale);
  cellH = Math.floor(cellH * scale);
  const width = cols * cellW;
  const height = rows * cellH;
  const spots: { x: number; y: number }[] = [];
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    spots.push({ x: col * cellW, y: row * cellH });
  }
  return { width, height, cell: { w: cellW, h: cellH }, spots };
}

export async function makeSheet(
  project: VideoProject,
  urls: Record<string, string>,
  signal?: AbortSignal,
): Promise<string | null> {
  try {
    const layouts = layoutClips(project.clips);
    const duration = layouts.reduce((max, l) => Math.max(max, l.end), 0);
    const times = sheetTimes(duration, 9);
    if (times.length === 0) {
      return null;
    }
    const frames = await grabFrames(project, urls, times, signal, 512);
    if (frames.length === 0) {
      return null;
    }
    const images: HTMLImageElement[] = [];
    for (const f of frames) {
      const img = new Image();
      img.src = f.jpeg;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Image load failed"));
      });
      images.push(img);
    }
    const first = images[0];
    const w = first.naturalWidth;
    const h = first.naturalHeight;
    const layout = sheetLayout(frames.length, w, h, 1568);
    const canvas = document.createElement("canvas");
    canvas.width = layout.width;
    canvas.height = layout.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return null;
    }
    ctx.fillStyle = "black";
    ctx.fillRect(0, 0, layout.width, layout.height);
    const fontSize = Math.max(1, Math.floor(layout.cell.h / 10));
    ctx.font = `bold ${fontSize}px sans-serif`;
    for (let i = 0; i < frames.length; i++) {
      const spot = layout.spots[i];
      const img = images[i];
      ctx.drawImage(img, spot.x, spot.y, layout.cell.w, layout.cell.h);
      const label = timeLabel(frames[i].time);
      const textWidth = ctx.measureText(label).width;
      const pad = Math.max(2, Math.floor(fontSize / 4));
      const boxW = textWidth + pad * 2;
      const boxH = fontSize + pad * 2;
      ctx.fillStyle = "rgba(0,0,0,0.7)";
      ctx.fillRect(spot.x, spot.y, boxW, boxH);
      ctx.fillStyle = "white";
      ctx.fillText(label, spot.x + pad, spot.y + pad + fontSize);
    }
    return canvas.toDataURL("image/jpeg", 0.82);
  } catch {
    return null;
  }
}

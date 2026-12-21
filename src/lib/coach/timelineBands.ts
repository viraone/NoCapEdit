import { hookIndex, playOrder } from "@/lib/coach/hookView";
import { pieceNames } from "@/lib/coach/pieceNames";
import { dragEdge } from "@/lib/coach/videoMap";
import type { Span } from "@/lib/coach/editPiece";

export const PART_COLORS = ["#8fb8ff", "#5fe0a8", "#c99bff", "#ffc14d"] as const;
export const MIN_BAND_PX = 20;

export type MissingPartKey = "Why" | "Proof" | "Ending";

export interface MissingTag {
  part: MissingPartKey;
  label: string;
}

export interface TimelineBand {
  pieceIndex: number;
  pos: number;
  name: string;
  color: string;
  start: number;
  end: number;
  cuts?: { start: number; end: number }[];
  movedFirst: boolean;
}

export function missingPartLabel(part: MissingPartKey): string {
  if (part === "Why") return "How it works";
  if (part === "Proof") return "Proof";
  return "Ending";
}

export function buildTimelineBands(
  pieces: { start: number; end: number; words: string; label?: string; cuts?: { start: number; end: number }[] }[],
  hookFirst: boolean
): TimelineBand[] {
  if (pieces.length === 0) return [];
  const hookAt = hookIndex(pieces);
  const hookOn = hookAt >= 1 && hookFirst;
  const order = playOrder(pieces, hookOn);
  const names = pieceNames(pieces, order);
  return order.map((pieceIndex, pos) => ({
    pieceIndex,
    pos,
    name: names[pieceIndex],
    color: PART_COLORS[pos % PART_COLORS.length],
    start: pieces[pieceIndex].start,
    end: pieces[pieceIndex].end,
    cuts: pieces[pieceIndex].cuts,
    movedFirst: hookOn && pos === 0,
  }));
}

export function bandPixelRect(
  band: { start: number; end: number },
  pxPerSec: number,
  minPx = MIN_BAND_PX
): { left: number; width: number } {
  const left = Math.max(0, band.start * pxPerSec);
  const rawWidth = Math.max(0, (band.end - band.start) * pxPerSec);
  return { left, width: Math.max(minPx, rawWidth) };
}

export function zoomRangeForBands(
  bands: { start: number; end: number }[],
  duration: number,
  viewWidth: number
): { zoom: number; scrollLeft: number } | null {
  if (bands.length === 0 || duration <= 0 || viewWidth <= 0) return null;
  const minStart = Math.min(...bands.map((b) => b.start));
  const maxEnd = Math.max(...bands.map((b) => b.end));
  const span = Math.max(2, maxEnd - minStart);
  const pad = Math.max(1, span * 0.1);
  const from = Math.max(0, minStart - pad);
  const to = Math.min(duration, maxEnd + pad);
  const usableW = Math.max(120, viewWidth - 40);
  const rawZoom = usableW / Math.max(2, to - from);
  const zoom = Math.max(2, Math.min(200, rawZoom));
  const scrollLeft = Math.max(0, Math.round(from * zoom));
  return { zoom, scrollLeft };
}

export function dragBandEdge(
  spans: Span[],
  index: number,
  edge: "start" | "end",
  time: number,
  videoSeconds: number,
  gaps: { start: number; end: number }[]
): Span[] {
  if (index < 0 || index >= spans.length) {
    return spans.map((s) => ({ ...s }));
  }
  return dragEdge(spans, index, edge, time, videoSeconds, gaps);
}

export function applyDragToPieces<
  T extends { start: number; end: number; cuts?: { start: number; end: number }[] }
>(pieces: T[], nextSpans: Span[]): T[] {
  return pieces.map((p, i) => {
    const next = nextSpans[i];
    if (next) {
      return {
        ...p,
        start: next.start,
        end: next.end,
        cuts: next.cuts,
      };
    }
    return p;
  });
}

import { create } from "zustand";
import type { FracBox } from "@/lib/watermark/applyMark";

export type MarkPlace =
  | "bottom"
  | "top"
  | "middle"
  | "bottom_left"
  | "bottom_right"
  | "top_left"
  | "top_right";

export const MARK_PLACES: readonly MarkPlace[] = [
  "bottom",
  "top",
  "middle",
  "bottom_left",
  "bottom_right",
  "top_left",
  "top_right",
];

const PLACE_BOXES: Record<MarkPlace, FracBox> = {
  bottom: { x: 0.2, y: 0.86, w: 0.6, h: 0.13 },
  top: { x: 0.2, y: 0.01, w: 0.6, h: 0.13 },
  middle: { x: 0.2, y: 0.43, w: 0.6, h: 0.14 },
  bottom_left: { x: 0.01, y: 0.84, w: 0.4, h: 0.15 },
  bottom_right: { x: 0.59, y: 0.84, w: 0.4, h: 0.15 },
  top_left: { x: 0.01, y: 0.01, w: 0.4, h: 0.15 },
  top_right: { x: 0.59, y: 0.01, w: 0.4, h: 0.15 },
};

/** PURE. A generous starting box for where the watermark was said to be; null for anything else. */
export function boxForPlace(place: unknown): FracBox | null {
  if (typeof place !== "string") {
    return null;
  }
  const key = place
    .toLowerCase()
    .trim()
    .replace(/[ _-]/g, "_");
  if (key in PLACE_BOXES) {
    const box = PLACE_BOXES[key as MarkPlace];
    return { x: box.x, y: box.y, w: box.w, h: box.h };
  }
  return null;
}

interface MarkAskState {
  /** The window to open, or null. */
  ask: { clipId: string; box: FracBox | null } | null;
  open(clipId: string, box: FracBox | null): void;
  close(): void;
}

export const useMarkAsk = create<MarkAskState>((set) => ({
  ask: null,
  open(clipId, box) {
    set({ ask: { clipId, box } });
  },
  close() {
    set({ ask: null });
  },
}));

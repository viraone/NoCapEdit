import type { BestPart } from "@/lib/chat/chatBridge";
import { lineAsOpening } from "@/lib/coach/lineAsOpening";

export const OPENING_DONE = "The pick now opens on that line. Nothing in your video is cut until you press Use these pieces.";
export const OPENING_NO_PICK = "Not done: the coach has no pick on its card yet.";
export const OPENING_VIDEO_CHANGED = "Not done: the video changed since the coach's pick. Let the coach pick again first.";

export type OpeningStep =
  | { ok: false; notice: string }
  | { ok: true; notice: string; pieces: BestPart["pieces"]; cleanStart: number };

export function openingFromChat(
  ask: { start: number; end: number; words: string },
  pick: BestPart | null,
  openingIndex: number,
  videoChanged: boolean
): OpeningStep {
  if (pick === null || pick.pieces.length === 0) {
    return { ok: false, notice: OPENING_NO_PICK };
  }

  if (videoChanged) {
    return { ok: false, notice: OPENING_VIDEO_CHANGED };
  }

  const index = openingIndex >= 0 && openingIndex < pick.pieces.length ? openingIndex : 0;

  return {
    ok: true,
    notice: OPENING_DONE,
    pieces: lineAsOpening(pick.pieces, index, { start: ask.start, end: ask.end, words: ask.words }),
    cleanStart: ask.start,
  };
}

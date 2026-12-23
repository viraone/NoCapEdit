import { type VideoProject } from "@/lib/models/project";
import { type AreaResult, pieceOf, pieceNumber } from "@/lib/chat/areas/shared";
import { boxForPlace } from "@/lib/watermark/markAsk";
import type { FracBox } from "@/lib/watermark/applyMark";

export const MARK_TYPES: readonly string[] = ["remove_watermark"];
export const MARK_ACTIONS: readonly string[] = ["remove_watermark"];

export type MarkChange = {
  type: "remove_watermark";
  summary: string;
  clipId: string;
  box: FracBox | null;
};

export function planMark(
  project: VideoProject,
  e: Record<string, unknown>
): AreaResult<MarkChange> {
  if (e.type !== "remove_watermark") {
    return null;
  }

  const asked = e.piece !== undefined && e.piece !== null;
  let clip;
  if (asked) {
    clip = pieceOf(project, e.piece);
    if (clip === null) {
      return { refused: "No such piece." };
    }
  } else {
    clip = project.clips.find((c) => !c.still);
    if (clip === undefined) {
      return { refused: "There is no video here to remove a watermark from." };
    }
  }

  if (clip.still) {
    return { refused: "That piece is a picture. A watermark can only be removed from a video." };
  }

  const box = boxForPlace(e.where);
  const on = asked && project.clips.length > 1 ? ` on clip ${pieceNumber(project, clip.id)}` : "";

  let summary;
  if (box !== null) {
    const place = String(e.where).toLowerCase().trim().replace(/[_-]/g, " ");
    summary = `Remove the watermark at the ${place}${on} (a window opens for you to check the box)`;
  } else {
    summary = `Remove a watermark${on} (a window opens for you to mark where it is)`;
  }

  return {
    change: {
      type: "remove_watermark",
      summary,
      clipId: clip.id,
      box
    }
  };
}

export function applyMark(): number {
  return 0;
}

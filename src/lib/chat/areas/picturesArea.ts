import { type VideoProject, type ImageOverlay } from "@/lib/models/project";
import { type AreaResult, NOT_POSSIBLE, parseClock, fmtClock, videoLength } from "@/lib/chat/areas/shared";

export function screenPictures(project: VideoProject): ImageOverlay[] {
  return project.overlays
    .filter((o): o is ImageOverlay => o.kind === "image")
    .sort((a, b) => a.start - b.start);
}

export const PICTURE_TYPES: readonly string[] = [
  "picture_look",
  "picture_time",
  "delete_picture",
  "cut_out_picture",
];

export const PICTURE_ACTIONS: readonly string[] = ["cut_out_picture"];

export type PictureSet = {
  x?: number;
  y?: number;
  width?: number;
  opacity?: number;
  layer?: "front" | "behind";
};

export type PicturesChange =
  | { type: "picture_look"; summary: string; overlayId: string; set: PictureSet }
  | { type: "picture_time"; summary: string; overlayId: string; start: number; end: number }
  | { type: "delete_picture"; summary: string; overlayId: string }
  | { type: "cut_out_picture"; summary: string; overlayId: string };

function isNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function findPicture(project: VideoProject, e: Record<string, unknown>): ImageOverlay | null {
  const picture = e.picture;
  if (typeof picture !== "string" || !/^P\d+$/.test(picture)) {
    return null;
  }
  const index = parseInt(picture.slice(1), 10) - 1;
  const list = screenPictures(project);
  return index >= 0 && index < list.length ? list[index] : null;
}

function planLook(overlay: ImageOverlay, e: Record<string, unknown>): AreaResult<PicturesChange> {
  const set: PictureSet = {};
  const where = e.where;
  if (where !== undefined) {
    if (where === "top") {
      set.y = 0.15;
    } else if (where === "middle") {
      set.y = 0.5;
    } else if (where === "bottom") {
      set.y = 0.85;
    } else {
      return { refused: NOT_POSSIBLE };
    }
  }
  if (e.x !== undefined) {
    if (!isNumber(e.x) || e.x < 0 || e.x > 100) {
      return { refused: NOT_POSSIBLE };
    }
    set.x = e.x / 100;
  }
  if (e.y !== undefined) {
    if (!isNumber(e.y) || e.y < 0 || e.y > 100) {
      return { refused: NOT_POSSIBLE };
    }
    set.y = e.y / 100;
  }
  if (e.size !== undefined) {
    if (!isNumber(e.size) || e.size < 5 || e.size > 100) {
      return { refused: NOT_POSSIBLE };
    }
    set.width = e.size / 100;
  }
  if (e.opacity !== undefined) {
    if (!isNumber(e.opacity) || e.opacity < 0 || e.opacity > 100) {
      return { refused: NOT_POSSIBLE };
    }
    set.opacity = e.opacity / 100;
  }
  if (e.layer !== undefined) {
    if (e.layer !== "front" && e.layer !== "behind") {
      return { refused: NOT_POSSIBLE };
    }
    set.layer = e.layer;
  }
  if (Object.keys(set).length === 0) {
    return { refused: NOT_POSSIBLE };
  }
  return {
    change: {
      type: "picture_look",
      summary: `Change picture ${e.picture}`,
      overlayId: overlay.id,
      set,
    },
  };
}

function planTime(project: VideoProject, overlay: ImageOverlay, e: Record<string, unknown>): AreaResult<PicturesChange> {
  let start = overlay.start;
  let end = overlay.end;
  if (e.from !== undefined) {
    const from = parseClock(e.from);
    if (from === null) {
      return { refused: NOT_POSSIBLE };
    }
    start = from;
  }
  if (e.to !== undefined) {
    const to = parseClock(e.to);
    if (to === null) {
      return { refused: NOT_POSSIBLE };
    }
    end = to;
  }
  if (e.from === undefined && e.to === undefined) {
    return { refused: NOT_POSSIBLE };
  }
  end = Math.min(end, videoLength(project));
  if (end - start < 0.5) {
    return { refused: "That is too short to see." };
  }
  return {
    change: {
      type: "picture_time",
      summary: `${e.picture} shows from ${fmtClock(start)} to ${fmtClock(end)}`,
      overlayId: overlay.id,
      start,
      end,
    },
  };
}

export function planPictures(project: VideoProject, e: Record<string, unknown>): AreaResult<PicturesChange> {
  const type = e.type;
  if (typeof type !== "string" || !PICTURE_TYPES.includes(type)) {
    return null;
  }
  const overlay = findPicture(project, e);
  if (!overlay) {
    return { refused: "There is no picture with that number." };
  }
  if (type === "picture_look") {
    return planLook(overlay, e);
  }
  if (type === "picture_time") {
    return planTime(project, overlay, e);
  }
  if (type === "delete_picture") {
    return {
      change: {
        type: "delete_picture",
        summary: `Remove picture ${e.picture}`,
        overlayId: overlay.id,
      },
    };
  }
  return {
    change: {
      type: "cut_out_picture",
      summary: `Remove the background of picture ${e.picture}`,
      overlayId: overlay.id,
    },
  };
}

export function applyPictures(draft: VideoProject, change: PicturesChange): boolean {
  const index = draft.overlays.findIndex((o) => o.id === change.overlayId && o.kind === "image");
  if (index === -1) {
    return false;
  }
  const overlay = draft.overlays[index] as ImageOverlay;
  if (change.type === "picture_look") {
    Object.assign(overlay, change.set);
    return true;
  }
  if (change.type === "picture_time") {
    overlay.start = change.start;
    overlay.end = change.end;
    return true;
  }
  if (change.type === "delete_picture") {
    draft.overlays.splice(index, 1);
    return true;
  }
  return false;
}

import { type VideoProject } from "@/lib/models/project";
import { type AreaResult, NOT_POSSIBLE, parseClock, fmtClock, videoLength } from "@/lib/chat/areas/shared";
import { screenPictures } from "@/lib/chat/areas/picturesArea";
import { screenTexts } from "@/lib/chat/areas/textArea";

export const FILE_TYPES: readonly string[] = ["add_picture", "add_music", "stick_to_video", "unstick", "add_intro_picture"];
export const FILE_ACTIONS: readonly string[] = ["add_picture", "add_music", "stick_to_video", "add_intro_picture"];

export type FilesChange =
  | { type: "add_picture"; summary: string; start: number; end: number; y: number | null; width: number | null }
  | { type: "add_music"; summary: string; volume: number | null }
  | { type: "stick_to_video"; summary: string; overlayId: string }
  | { type: "unstick"; summary: string; overlayId: string }
  | { type: "add_intro_picture"; summary: string; seconds: number };

function isNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function findOverlay(project: VideoProject, e: Record<string, unknown>): { id: string; track?: object | null } | null | "NOT_POSSIBLE" {
  const text = e.text;
  const picture = e.picture;
  const hasText = typeof text === "string";
  const hasPicture = typeof picture === "string";
  if (hasText === hasPicture) {
    return "NOT_POSSIBLE";
  }
  let ref: string;
  let list: { id: string; track?: object | null }[];
  if (hasText) {
    ref = (text as string).toUpperCase();
    list = screenTexts(project);
  } else {
    ref = (picture as string).toUpperCase();
    list = screenPictures(project);
  }
  const match = ref.match(/^([TP])(\d+)$/);
  if (!match) {
    return "NOT_POSSIBLE";
  }
  const index = parseInt(match[2], 10) - 1;
  if (index < 0 || index >= list.length) {
    return null;
  }
  return { id: list[index].id, track: list[index].track };
}

function planAddPicture(project: VideoProject, e: Record<string, unknown>): AreaResult<FilesChange> {
  if (project.clips.length === 0) {
    return { refused: "There is no video yet." };
  }
  const length = videoLength(project);
  let start = 0;
  let end = length;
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
  if (end <= start) {
    return { refused: NOT_POSSIBLE };
  }
  let y: number | null = null;
  if (e.where !== undefined) {
    if (e.where === "top") {
      y = 0.15;
    } else if (e.where === "middle") {
      y = 0.5;
    } else if (e.where === "bottom") {
      y = 0.85;
    } else {
      return { refused: NOT_POSSIBLE };
    }
  }
  let width: number | null = null;
  if (e.size !== undefined) {
    if (!isNumber(e.size) || e.size < 5 || e.size > 100) {
      return { refused: NOT_POSSIBLE };
    }
    width = e.size / 100;
  }
  const summary =
    e.from === undefined && e.to === undefined
      ? "Add your picture (the one you pasted here, or one you choose), for the whole video"
      : `Add your picture (the one you pasted here, or one you choose), from ${fmtClock(start)} to ${fmtClock(end)}`;
  return {
    change: {
      type: "add_picture",
      summary,
      start,
      end,
      y,
      width,
    },
  };
}

function planAddMusic(project: VideoProject, e: Record<string, unknown>): AreaResult<FilesChange> {
  let volume: number | null = null;
  if (e.volume !== undefined) {
    if (!isNumber(e.volume) || e.volume < 0 || e.volume > 100) {
      return { refused: NOT_POSSIBLE };
    }
    volume = e.volume / 100;
  }
  let summary = project.music
    ? "Replace the music with a file you choose"
    : "Add music from a file you choose";
  if (volume !== null) {
    const percent = Math.round(volume * 100);
    summary = `${summary}, at ${percent}% volume`;
  }
  return {
    change: {
      type: "add_music",
      summary,
      volume,
    },
  };
}

function planStick(project: VideoProject, e: Record<string, unknown>): AreaResult<FilesChange> {
  const overlay = findOverlay(project, e);
  if (overlay === "NOT_POSSIBLE") {
    return { refused: NOT_POSSIBLE };
  }
  if (!overlay) {
    return { refused: "There is nothing on screen with that number." };
  }
  const ref = (typeof e.text === "string" ? e.text : (e.picture as string)).toUpperCase();
  return {
    change: {
      type: "stick_to_video",
      summary: `Make ${ref} follow what it sits on in the video`,
      overlayId: overlay.id,
    },
  };
}

function planIntroPicture(project: VideoProject, e: Record<string, unknown>): AreaResult<FilesChange> {
  if (project.clips.length === 0) {
    return { refused: "There is no video yet." };
  }
  let seconds = 3;
  if (e.seconds !== undefined) {
    if (!isNumber(e.seconds) || e.seconds < 1 || e.seconds > 10) {
      return { refused: NOT_POSSIBLE };
    }
    seconds = e.seconds;
  }
  const shown = Number.isInteger(seconds) ? seconds : Math.round(seconds * 10) / 10;
  const summary = `Show your picture (the one you pasted here, or one you choose) as the first ${shown} s of the video, before the video starts. Everything after it moves later by ${shown} s.`;
  return {
    change: {
      type: "add_intro_picture",
      summary,
      seconds,
    },
  };
}

function planUnstick(project: VideoProject, e: Record<string, unknown>): AreaResult<FilesChange> {
  const overlay = findOverlay(project, e);
  if (overlay === "NOT_POSSIBLE") {
    return { refused: NOT_POSSIBLE };
  }
  if (!overlay) {
    return { refused: "There is nothing on screen with that number." };
  }
  if (overlay.track === undefined || overlay.track === null) {
    return { refused: "That is not following anything." };
  }
  const ref = (typeof e.text === "string" ? e.text : (e.picture as string)).toUpperCase();
  return {
    change: {
      type: "unstick",
      summary: `Stop ${ref} following the video`,
      overlayId: overlay.id,
    },
  };
}

export function planFiles(project: VideoProject, e: Record<string, unknown>): AreaResult<FilesChange> {
  const type = e.type;
  if (typeof type !== "string" || !FILE_TYPES.includes(type)) {
    return null;
  }
  if (type === "add_picture") {
    return planAddPicture(project, e);
  }
  if (type === "add_music") {
    return planAddMusic(project, e);
  }
  if (type === "stick_to_video") {
    return planStick(project, e);
  }
  if (type === "add_intro_picture") {
    return planIntroPicture(project, e);
  }
  return planUnstick(project, e);
}

export function applyFiles(draft: VideoProject, change: FilesChange): boolean {
  if (change.type !== "unstick") {
    return false;
  }
  const overlay = draft.overlays.find((o) => o.id === change.overlayId);
  if (!overlay) {
    return false;
  }
  (overlay as { track?: object | null }).track = null;
  return true;
}

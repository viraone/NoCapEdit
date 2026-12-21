import { create } from "zustand";
import type { VideoProject } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";
import { screenTexts } from "@/lib/chat/areas/textArea";
import { screenPictures } from "@/lib/chat/areas/picturesArea";
import { fmtClock } from "@/lib/chat/areas/shared";

export const POINTER_MEMORY_MS = 5_000;

export type PointedTarget =
  | { kind: "text"; id: string; ref: string; words: string; start: number; end: number; x: number; y: number }
  | { kind: "picture"; id: string; ref: string; name: string; start: number; end: number; x: number; y: number }
  | { kind: "caption"; id: string; words: string; start: number; end: number }
  | { kind: "clip"; id: string; piece: number; name: string; start: number; end: number }
  | { kind: "time"; time: number };

export interface PointerRecord {
  projectId: string;
  target: PointedTarget;
  at: number;
  pinned: boolean;
}

export function pointFromOverlay(project: VideoProject, overlayId: string): PointedTarget | null {
  const texts = screenTexts(project);
  const textIdx = texts.findIndex((ov) => ov.id === overlayId);
  if (textIdx !== -1) {
    const ov = texts[textIdx];
    return {
      kind: "text",
      id: ov.id,
      ref: `T${textIdx + 1}`,
      words: ov.text.trim(),
      start: ov.start,
      end: ov.end,
      x: ov.x,
      y: ov.y,
    };
  }

  const pictures = screenPictures(project);
  const picIdx = pictures.findIndex((ov) => ov.id === overlayId);
  if (picIdx !== -1) {
    const ov = pictures[picIdx];
    return {
      kind: "picture",
      id: ov.id,
      ref: `P${picIdx + 1}`,
      name: ov.name,
      start: ov.start,
      end: ov.end,
      x: ov.x,
      y: ov.y,
    };
  }

  return null;
}

export function pointFromCue(project: VideoProject, cueId: string): PointedTarget | null {
  const cue = project.cues.find((c) => c.id === cueId);
  if (!cue) {
    return null;
  }
  return {
    kind: "caption",
    id: cue.id,
    words: cue.text.trim(),
    start: cue.start,
    end: cue.end,
  };
}

export function pointFromClip(project: VideoProject, clipId: string): PointedTarget | null {
  const layouts = layoutClips(project.clips);
  const l = layouts.find((l) => l.clip.id === clipId);
  if (!l) {
    return null;
  }
  return {
    kind: "clip",
    id: l.clip.id,
    piece: l.index + 1,
    name: l.clip.name,
    start: l.start,
    end: l.end,
  };
}

export function pointFromTime(time: number): PointedTarget {
  return {
    kind: "time",
    time: Math.max(0, Math.round(time * 10) / 10),
  };
}

export function activePointer(record: PointerRecord | null, projectId: string, now: number = Date.now()): PointedTarget | null {
  if (!record || record.projectId !== projectId) {
    return null;
  }
  if (record.pinned) {
    return record.target;
  }
  if (now - record.at >= 0 && now - record.at <= POINTER_MEMORY_MS) {
    return record.target;
  }
  return null;
}

function truncate(s: string, max: number): string {
  if (s.length <= max) {
    return s;
  }
  return s.slice(0, max) + "…";
}

export function pointerChipLabel(target: PointedTarget): string {
  switch (target.kind) {
    case "text": {
      const short = truncate(target.words, 24);
      return target.words ? `this title "${short}"` : "this title";
    }
    case "picture": {
      const short = truncate(target.name, 24);
      return target.name ? `this picture "${short}"` : "this picture";
    }
    case "caption":
      return `this caption (${fmtClock(target.start)})`;
    case "clip":
      return `piece ${target.piece}`;
    case "time":
      return fmtClock(target.time);
  }
}

export function pointerFacts(target: PointedTarget | null): string {
  if (!target) {
    return "";
  }
  const header = "\nPOINTED AT RIGHT NOW (what the user means by \"this\", \"that\", \"here\", \"from here\"):\n";
  let lines = "";
  switch (target.kind) {
    case "text":
      lines += `Kind: text title\n`;
      lines += `Reference: ${target.ref}\n`;
      lines += `Id: ${target.id}\n`;
      lines += `Words: "${target.words}"\n`;
      lines += `Time: ${fmtClock(target.start)} to ${fmtClock(target.end)}\n`;
      lines += `Position: ${Math.round(target.x * 100)}% across, ${Math.round(target.y * 100)}% down\n`;
      break;
    case "picture":
      lines += `Kind: picture sticker\n`;
      lines += `Reference: ${target.ref}\n`;
      lines += `Id: ${target.id}\n`;
      lines += `Name: "${target.name}"\n`;
      lines += `Time: ${fmtClock(target.start)} to ${fmtClock(target.end)}\n`;
      lines += `Position: ${Math.round(target.x * 100)}% across, ${Math.round(target.y * 100)}% down\n`;
      break;
    case "caption":
      lines += `Kind: caption\n`;
      lines += `Id: ${target.id}\n`;
      lines += `Words: "${target.words}"\n`;
      lines += `Time: ${fmtClock(target.start)} to ${fmtClock(target.end)}\n`;
      break;
    case "clip":
      lines += `Kind: video clip\n`;
      lines += `Piece: ${target.piece}\n`;
      lines += `Id: ${target.id}\n`;
      lines += `Name: "${target.name}"\n`;
      lines += `Time: ${fmtClock(target.start)} to ${fmtClock(target.end)}\n`;
      break;
    case "time":
      lines += `Kind: exact time on the timeline\n`;
      lines += `Time: ${fmtClock(target.time)}\n`;
      break;
  }
  return header + lines;
}

export function needsPointer(askText: string): boolean {
  const s = askText.trim();
  if (!s) {
    return false;
  }
  const editVerb = /\b(?:make|move|change|delete|remove|resize|hide|cut|trim|split|zoom|color|colour|turn|put|fade|speed|slow|clean|stick|unstick|duplicate|fix|replace|scale|bigger|smaller|red|blue|yellow|green|white|black|up|down|left|right)\b/i;
  const pointerPhrase = /\b(?:from\s+here|to\s+here|right\s+here|at\s+here|here|this\s+(?:text|title|sticker|picture|image|caption|clip|piece|part|one)|that\s+(?:text|title|sticker|picture|image|caption|clip|piece|part|one)|this|that)\b/i;
  const explicitTarget = /\b(?:T\d+|P\d+|piece\s+\d+|clip\s+\d+|\d+:\d{2}|\d+[\s-]seconds?|\d+s\b|tiktok|reel|reels|story|stories|youtube|shorts?|square|widescreen|vertical|video|music|song|voice|audio|sound|captions|subtitles|all\b|every\b|opening|intro|post|share|export|schedule|what\s+is|why|how|should)\b/i;

  if (!editVerb.test(s)) {
    return false;
  }
  if (!pointerPhrase.test(s)) {
    return false;
  }
  if (explicitTarget.test(s)) {
    return false;
  }
  return true;
}

function isPlaceholder(v: unknown): boolean {
  return v === undefined || v === null || (typeof v === "string" && /^(this|that|here|pointed)$/i.test(v.trim()));
}

export function applyPointerToRaw(raw: unknown[], target: PointedTarget | null): unknown[] {
  if (!target || !Array.isArray(raw)) {
    return raw;
  }

  return raw.map((entry) => {
    if (typeof entry !== "object" || entry === null) {
      return entry;
    }
    const e = entry as Record<string, unknown>;
    const action = e.type as string | undefined;

    const textActions = ["set_text", "text_look", "text_time", "delete_text", "stick_to_video", "unstick"];
    if (target.kind === "text" && action && textActions.includes(action)) {
      if (isPlaceholder(e.text) || (typeof e.text === "string" && !/^T\d+$/i.test(e.text.trim()) && e.picture === undefined)) {
        return { ...e, text: target.ref };
      }
    }

    const pictureActions = ["picture_look", "picture_time", "delete_picture", "cut_out_picture", "stick_to_video", "unstick"];
    if (target.kind === "picture" && action && pictureActions.includes(action)) {
      if (isPlaceholder(e.picture) || (typeof e.picture === "string" && !/^P\d+$/i.test(e.picture.trim()) && e.text === undefined)) {
        return { ...e, picture: target.ref };
      }
    }

    const captionActions = ["fix_caption", "delete_caption"];
    if (target.kind === "caption" && action && captionActions.includes(action)) {
      if (isPlaceholder(e.at)) {
        return { ...e, at: fmtClock(target.start) };
      }
    }

    const clipActions = ["remove_piece", "move_piece", "trim_piece", "duplicate_piece", "join_fade", "speed", "sound_setting", "piece_volume", "clean_noise", "original_sound", "zoom_piece", "frame_fit", "follow_person"];
    if (target.kind === "clip" && action && clipActions.includes(action)) {
      if (isPlaceholder(e.piece)) {
        return { ...e, piece: target.piece };
      }
    }

    const t = target.kind === "time" ? target.time : target.start;
    if (action === "split_piece") {
      if (isPlaceholder(e.at)) {
        return { ...e, at: fmtClock(t) };
      }
    }
    if (action === "cut_start") {
      if (isPlaceholder(e.seconds)) {
        return { ...e, seconds: t };
      }
    }
    if (action === "cut_time") {
      const next = { ...e };
      if (isPlaceholder(e.from)) {
        next.from = fmtClock(t);
      }
      if (isPlaceholder(e.to)) {
        next.to = fmtClock(t);
      }
      return next;
    }

    return entry;
  });
}

interface ChatPointerState {
  pointing: boolean;
  record: PointerRecord | null;
  setPointing: (on: boolean) => void;
  togglePointing: () => void;
  point: (projectId: string, target: PointedTarget, pinned: boolean, now?: number) => void;
  clear: () => void;
  current: (projectId: string, now?: number) => PointedTarget | null;
}

export const useChatPointer = create<ChatPointerState>((set, get) => ({
  pointing: false,
  record: null,
  setPointing: (on: boolean) => {
    set({ pointing: on });
  },
  togglePointing: () => {
    set((state) => ({ pointing: !state.pointing }));
  },
  point: (projectId: string, target: PointedTarget, pinned: boolean, now?: number) => {
    const at = now ?? Date.now();
    set({ record: { projectId, target, at, pinned } });
  },
  clear: () => {
    set({ record: null });
  },
  current: (projectId: string, now?: number) => {
    return activePointer(get().record, projectId, now);
  },
}));

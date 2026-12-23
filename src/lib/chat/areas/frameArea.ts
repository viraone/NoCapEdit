import { type VideoProject } from "@/lib/models/project";
import { FRAME_FORMATS, getFormat } from "@/lib/models/formats";
import { fillFrame, fitFrame, fitZoom, splitClipAt } from "@/lib/models/clipOps";
import { clampPan } from "@/lib/models/placement";
import { layoutClips } from "@/lib/models/timeline";
import { type AreaResult, NOT_POSSIBLE, pieceOf } from "@/lib/chat/areas/shared";

export const FRAME_TYPES: readonly string[] = ["zoom_piece", "frame_fit", "format", "follow_person"];
export const FRAME_ACTIONS: readonly string[] = ["follow_person"];

export type FrameChange =
  | { type: "zoom_piece"; summary: string; clipIds: string[]; zoom: number; toward: "left" | "right" | "up" | "down" | "center" | null }
  | { type: "frame_fit"; summary: string; clipIds: string[]; mode: "fill" | "whole"; spans?: { assetId: string; from: number; to: number }[] }
  | { type: "format"; summary: string; formatId: string }
  | { type: "follow_person"; summary: string; clipIds: string[] };

const SHAPE_ALIASES: Record<string, string> = {
  "9:16": "vertical",
  "1:1": "square",
  "16:9": "widescreen",
  "4:5": "ig-portrait",
};

const TOWARDS = ["left", "right", "up", "down", "center"];

function parseTime(v: unknown): number | null {
  if (typeof v === "number") {
    return Number.isFinite(v) ? v : null;
  }
  if (typeof v === "string") {
    const s = v.trim();
    if (/^\d+:\d{1,2}(\.\d+)?$/.test(s)) {
      const [m, sec] = s.split(":");
      return parseInt(m, 10) * 60 + parseFloat(sec);
    }
    if (/^\d+(\.\d+)?$/.test(s)) {
      return parseFloat(s);
    }
  }
  return null;
}

function targetsOf(project: VideoProject, e: Record<string, unknown>): { refused: string } | { clips: { id: string }[]; label: string } {
  if (e.piece !== undefined) {
    const clip = pieceOf(project, e.piece);
    if (!clip) {
      return { refused: NOT_POSSIBLE };
    }
    return { clips: [clip], label: `piece ${e.piece}` };
  }
  if (project.clips.length === 0) {
    return { refused: NOT_POSSIBLE };
  }
  return { clips: project.clips, label: "the whole video" };
}

export function planFrame(project: VideoProject, e: Record<string, unknown>): AreaResult<FrameChange> {
  if (!FRAME_TYPES.includes(e.type as string)) {
    return null;
  }

  if (e.type === "zoom_piece") {
    const zoom = e.zoom;
    // "Zoom out" below 1 means: show the whole picture.
    if (typeof zoom === "number" && zoom > 0 && zoom < 1) {
      const whole = targetsOf(project, e);
      if ("refused" in whole) {
        return whole;
      }
      return {
        change: {
          type: "frame_fit",
          summary: `Show the whole picture on ${whole.label}`,
          clipIds: whole.clips.map((c) => c.id),
          mode: "whole",
        },
      };
    }
    if (typeof zoom !== "number" || zoom < 1 || zoom > 4) {
      return { refused: "Zoom can be from 1 to 4 times." };
    }
    let toward: "left" | "right" | "up" | "down" | "center" | null = null;
    if (e.toward !== undefined && e.toward !== null) {
      if (typeof e.toward !== "string" || !TOWARDS.includes(e.toward)) {
        return { refused: NOT_POSSIBLE };
      }
      toward = e.toward as "left" | "right" | "up" | "down" | "center";
    }
    const t = targetsOf(project, e);
    if ("refused" in t) {
      return t;
    }
    return {
      change: {
        type: "zoom_piece",
        summary: `Zoom ${zoom}× on ${t.label}`,
        clipIds: t.clips.map((c) => c.id),
        zoom,
        toward,
      },
    };
  }

  if (e.type === "frame_fit") {
    const mode = e.mode;
    if (mode !== "fill" && mode !== "whole") {
      return { refused: NOT_POSSIBLE };
    }
    if (e.from !== undefined && e.to !== undefined) {
      const from = parseTime(e.from);
      const to = parseTime(e.to);
      if (from === null || to === null || to <= from) {
        return { refused: NOT_POSSIBLE };
      }
      const spans: { assetId: string; from: number; to: number }[] = [];
      for (const l of layoutClips(project.clips)) {
        const overlap = Math.min(to, l.end) - Math.max(from, l.start);
        if (overlap > 0.05) {
          spans.push({
            assetId: l.clip.assetId,
            from: l.clip.inPoint + (Math.max(from, l.start) - l.start) * l.clip.speed,
            to: l.clip.inPoint + (Math.min(to, l.end) - l.start) * l.clip.speed,
          });
        }
      }
      if (spans.length === 0) {
        return { refused: NOT_POSSIBLE };
      }
      const summary = (mode === "whole" ? "Show the whole picture from " : "Fill the frame from ") + e.from + " to " + e.to;
      return {
        change: {
          type: "frame_fit",
          summary,
          clipIds: [],
          spans,
          mode,
        },
      };
    }
    const t = targetsOf(project, e);
    if ("refused" in t) {
      return t;
    }
    const summary = mode === "fill" ? `Fill the frame on ${t.label}` : `Show the whole picture on ${t.label}`;
    return {
      change: {
        type: "frame_fit",
        summary,
        clipIds: t.clips.map((c) => c.id),
        mode,
      },
    };
  }

  if (e.type === "format") {
    if (typeof e.shape !== "string") {
      return { refused: "There is no shape called that." };
    }
    const raw = e.shape.toLowerCase().trim();
    const id = SHAPE_ALIASES[raw] ?? raw;
    const format = FRAME_FORMATS.find((f) => f.id === id);
    if (!format) {
      return { refused: "There is no shape called that." };
    }
    if (id === project.formatId) {
      return { refused: "The video already has that shape." };
    }
    return {
      change: {
        type: "format",
        summary: `Shape ${format.id} (${format.width}×${format.height})`,
        formatId: format.id,
      },
    };
  }

  // follow_person
  const t = targetsOf(project, e);
  if ("refused" in t) {
    return t;
  }
  return {
    change: {
      type: "follow_person",
      summary: `Keep the person in the picture on ${t.label}`,
      clipIds: t.clips.map((c) => c.id),
    },
  };
}

function wantedPan(toward: "left" | "right" | "up" | "down" | "center") {
  if (toward === "center") {
    return { x: 0, y: 0 };
  }
  if (toward === "left") {
    return { x: 1, y: 0 };
  }
  if (toward === "right") {
    return { x: -1, y: 0 };
  }
  if (toward === "up") {
    return { x: 0, y: 1 };
  }
  return { x: 0, y: -1 };
}

export function applyFrame(draft: VideoProject, change: FrameChange): boolean {
  const format = getFormat(draft.formatId);
  const frame = { width: format.width, height: format.height };

  if (change.type === "zoom_piece") {
    let changed = false;
    for (const id of change.clipIds) {
      const clip = draft.clips.find((c) => c.id === id);
      if (!clip) {
        continue;
      }
      clip.zoom = change.zoom;
      const source = { width: clip.width, height: clip.height };
      if (change.toward !== null) {
        const wanted = wantedPan(change.toward);
        clip.pan = clampPan(wanted, source, clip.zoom, frame);
      } else {
        clip.pan = clampPan(clip.pan, source, clip.zoom, frame);
      }
      changed = true;
    }
    return changed;
  }

  if (change.type === "frame_fit") {
    let changed = false;
    if (change.spans) {
      for (const span of change.spans) {
        for (const s of [span.from, span.to]) {
          const clip = draft.clips.find(
            (c) => c.assetId === span.assetId && s > c.inPoint + 0.05 && s < c.outPoint - 0.05
          );
          if (clip) {
            const l = layoutClips(draft.clips).find((x) => x.clip.id === clip.id);
            if (l) {
              const t = l.start + (s - clip.inPoint) / clip.speed;
              splitClipAt(draft, t);
            }
          }
        }
        for (const clip of draft.clips) {
          if (clip.assetId !== span.assetId) {
            continue;
          }
          const mid = (clip.inPoint + clip.outPoint) / 2;
          if (mid >= span.from && mid <= span.to) {
            if (change.mode === "fill") {
              fillFrame(clip);
            } else {
              fitFrame(clip, fitZoom({ width: clip.width, height: clip.height }, frame));
            }
            changed = true;
          }
        }
      }
      return changed;
    }
    for (const id of change.clipIds) {
      const clip = draft.clips.find((c) => c.id === id);
      if (!clip) {
        continue;
      }
      if (change.mode === "fill") {
        fillFrame(clip);
      } else {
        fitFrame(clip, fitZoom({ width: clip.width, height: clip.height }, frame));
      }
      changed = true;
    }
    return changed;
  }

  if (change.type === "format") {
    draft.formatId = change.formatId;
    for (const clip of draft.clips) {
      clip.reframe = null;
    }
    return true;
  }

  return false;
}

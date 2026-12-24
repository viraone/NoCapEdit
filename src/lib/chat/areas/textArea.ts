import {
  type VideoProject,
  type TextOverlay,
  type FontKey,
  type TextAnimation,
  createTextOverlay,
} from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";
import { getFormat } from "@/lib/models/formats";
import { FONT_KEYS } from "@/lib/captions/fonts";
import { stickerLook } from "@/lib/captions/bannerLook";
import {
  type AreaResult,
  NOT_POSSIBLE,
  parseClock,
  fmtClock,
  videoLength,
} from "@/lib/chat/areas/shared";

export const TEXT_TYPES: readonly string[] = [
  "add_text",
  "text_look",
  "text_time",
  "delete_text",
];

export type TextSet = {
  fontFamily?: FontKey;
  color?: string;
  background?: string | null;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  uppercase?: boolean;
  animation?: TextAnimation;
  x?: number;
  y?: number;
};

export type TextChange =
  | {
      type: "add_text";
      summary: string;
      variant: "title" | "banner";
      text: string;
      start: number;
      end: number;
      y: number | null;
      tag?: string;
      small?: boolean;
      last?: number;
      spans?: { assetId: string; from: number; to: number }[];
    }
  | { type: "text_look"; summary: string; overlayId: string; set: TextSet; tag?: string | null }
  | { type: "text_time"; summary: string; overlayId: string; start: number; end: number }
  | { type: "delete_text"; summary: string; overlayId: string };

export function screenTexts(project: VideoProject): TextOverlay[] {
  return project.overlays
    .filter((o): o is TextOverlay => o.kind === "text" && o.text.trim() !== "")
    .sort((a, b) => a.start - b.start);
}

function whereY(v: unknown): number | null {
  if (v === "top") {
    return 0.15;
  }
  if (v === "middle") {
    return 0.5;
  }
  if (v === "bottom") {
    return 0.85;
  }
  return null;
}

function readColour(v: unknown): { ok: true; value: string } | { ok: false } {
  if (typeof v !== "string") {
    return { ok: false };
  }
  const names: Record<string, string> = {
    white: "#ffffff",
    black: "#000000",
    yellow: "#ffd60a",
    red: "#ff3b30",
    green: "#34c759",
    blue: "#0a84ff",
    orange: "#ff9f0a",
    pink: "#ff2d92",
    purple: "#bf5af2",
  };
  const lower = v.toLowerCase();
  if (names[lower]) {
    return { ok: true, value: names[lower] };
  }
  if (/^#[0-9a-fA-F]{6}$/.test(v)) {
    return { ok: true, value: v.toLowerCase() };
  }
  return { ok: false };
}

type TimeResult = { start: number; end: number } | { refused: string };

function timeRange(
  e: Record<string, unknown>,
  defaultStart: number,
  defaultEnd: number,
  len: number
): TimeResult {
  let start = defaultStart;
  let end = defaultEnd;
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
    end = Math.min(to, len);
  }
  if (end - start < 0.5) {
    return { refused: "That is too short to read." };
  }
  return { start, end };
}

function findOverlay(
  project: VideoProject,
  e: Record<string, unknown>
): { overlay: TextOverlay } | { refused: string } {
  if (typeof e.text !== "string" || !/^T\d+$/.test(e.text)) {
    return { refused: "There is no text with that number." };
  }
  const index = parseInt(e.text.slice(1), 10) - 1;
  const list = screenTexts(project);
  const overlay = list[index];
  if (!overlay) {
    return { refused: "There is no text with that number." };
  }
  return { overlay };
}

export function planText(
  project: VideoProject,
  e: Record<string, unknown>
): AreaResult<TextChange> {
  const type = e.type;
  if (typeof type !== "string" || !TEXT_TYPES.includes(type)) {
    return null;
  }

  if (type === "add_text") {
    const words = typeof e.words === "string" ? e.words.trim() : "";
    if (words.length < 1 || words.length > 80) {
      return { refused: "Give the words to show, up to 80 characters." };
    }
    const variant = e.style === "banner" ? "banner" : "title";
    const small = e.size === "small";
    const len = videoLength(project);
    const rawLast = typeof e.last === "string" ? Number(e.last) : e.last;
    const last =
      typeof rawLast === "number" && Number.isFinite(rawLast) && rawLast > 0 && rawLast <= 60
        ? rawLast
        : undefined;
    const onFrom = typeof e.on_from === "number" ? e.on_from : undefined;
    const onTo = typeof e.on_to === "number" ? e.on_to : undefined;
    let start: number;
    let end: number;
    let spans: { assetId: string; from: number; to: number }[] | undefined;
    if (last !== undefined) {
      start = Math.max(0, len - last);
      end = len;
    } else if (
      onFrom !== undefined &&
      onTo !== undefined &&
      Number.isFinite(onFrom) &&
      Number.isFinite(onTo) &&
      onTo > onFrom
    ) {
      spans = [];
      for (const l of layoutClips(project.clips)) {
        const overlap = Math.min(onTo, l.end) - Math.max(onFrom, l.start);
        if (overlap > 0.05) {
          spans.push({
            assetId: l.clip.assetId,
            from: l.clip.inPoint + (Math.max(onFrom, l.start) - l.start) * l.clip.speed,
            to: l.clip.inPoint + (Math.min(onTo, l.end) - l.start) * l.clip.speed,
          });
        }
      }
      if (spans.length === 0) {
        return { refused: NOT_POSSIBLE };
      }
      start = Math.max(0, Math.min(onFrom, len));
      end = Math.max(0, Math.min(onTo, len));
    } else {
      const range = timeRange(e, 0, len, len);
      if ("refused" in range) {
        return { refused: range.refused };
      }
      start = range.start;
      end = range.end;
    }
    const y = whereY(e.where);
    let summary: string;
    if (last !== undefined) {
      summary = `Add "${words}" during the last ${last} seconds`;
    } else {
      summary = `Add "${words}" from ${fmtClock(start)} to ${fmtClock(end)}`;
    }
    if (e.where === "top") {
      summary += ", at the top";
    } else if (e.where === "middle") {
      summary += ", in the middle";
    } else if (e.where === "bottom") {
      summary += ", at the bottom";
    }
    if (small) {
      summary += ", small";
    }
    let tag: string | undefined;
    if (variant === "banner" && e.tag !== undefined) {
      if (typeof e.tag !== "string") {
        return { refused: "Keep the small tag to 30 characters." };
      }
      const trimmed = e.tag.trim();
      if (trimmed.length > 30) {
        return { refused: "Keep the small tag to 30 characters." };
      }
      if (trimmed.length >= 1) {
        tag = trimmed;
        summary += `, with the small tag "${tag}"`;
      }
    }
    return {
      change: {
        type: "add_text",
        summary,
        variant,
        text: words,
        start,
        end,
        y,
        ...(small ? { small: true } : {}),
        tag,
        ...(last !== undefined ? { last } : {}),
        spans,
      },
    };
  }

  const found = findOverlay(project, e);
  if ("refused" in found) {
    return { refused: found.refused };
  }
  const overlay = found.overlay;

  if (type === "text_look") {
    const set: TextSet = {};
    if (e.font !== undefined) {
      if (typeof e.font !== "string") {
        return { refused: "There is no font called that." };
      }
      const font = e.font.toLowerCase();
      if (!(FONT_KEYS as readonly string[]).includes(font)) {
        return { refused: "There is no font called that." };
      }
      set.fontFamily = font as FontKey;
    }
    if (e.color !== undefined) {
      const colour = readColour(e.color);
      if (!colour.ok) {
        return { refused: "Use a colour name or a code like #ffcc00." };
      }
      set.color = colour.value;
    }
    if (e.background !== undefined) {
      if (e.background === "none") {
        set.background = null;
      } else {
        const colour = readColour(e.background);
        if (!colour.ok) {
          return { refused: "Use a colour name or a code like #ffcc00." };
        }
        set.background = colour.value;
      }
    }
    if (e.size !== undefined) {
      if (e.size === "small") {
        set.fontSize = 0.03;
      } else if (e.size === "normal") {
        set.fontSize = 0.045;
      } else if (e.size === "big") {
        set.fontSize = 0.065;
      } else {
        return { refused: NOT_POSSIBLE };
      }
    }
    if (e.bold !== undefined) {
      if (typeof e.bold !== "boolean") {
        return { refused: NOT_POSSIBLE };
      }
      set.bold = e.bold;
    }
    if (e.italic !== undefined) {
      if (typeof e.italic !== "boolean") {
        return { refused: NOT_POSSIBLE };
      }
      set.italic = e.italic;
    }
    if (e.uppercase !== undefined) {
      if (typeof e.uppercase !== "boolean") {
        return { refused: NOT_POSSIBLE };
      }
      set.uppercase = e.uppercase;
    }
    if (e.animation !== undefined) {
      const anims: readonly string[] = ["none", "pop", "typewriter", "slide", "bounce"];
      if (typeof e.animation !== "string" || !anims.includes(e.animation)) {
        return { refused: NOT_POSSIBLE };
      }
      set.animation = e.animation as TextAnimation;
    }
    if (e.where !== undefined) {
      const y = whereY(e.where);
      if (y === null) {
        return { refused: NOT_POSSIBLE };
      }
      set.y = y;
    }
    if (e.x !== undefined) {
      if (typeof e.x !== "number" || e.x < 0 || e.x > 100) {
        return { refused: NOT_POSSIBLE };
      }
      set.x = e.x / 100;
    }
    if (e.y !== undefined) {
      if (typeof e.y !== "number" || e.y < 0 || e.y > 100) {
        return { refused: NOT_POSSIBLE };
      }
      set.y = e.y / 100;
    }
    let tag: string | null | undefined;
    if (e.tag !== undefined) {
      if (overlay.variant !== "banner") {
        return { refused: "Only a banner can have a small tag." };
      }
      if (typeof e.tag !== "string") {
        return { refused: NOT_POSSIBLE };
      }
      if (e.tag.length > 30) {
        return { refused: NOT_POSSIBLE };
      }
      if (e.tag === "") {
        tag = null;
      } else {
        tag = e.tag;
      }
    }
    if (Object.keys(set).length === 0 && tag === undefined) {
      return { refused: NOT_POSSIBLE };
    }
    const summary = `Change the look of ${e.text}`;
    return {
      change: {
        type: "text_look",
        summary,
        overlayId: overlay.id,
        set,
        tag,
      },
    };
  }

  if (type === "text_time") {
    if (e.from === undefined && e.to === undefined) {
      return { refused: NOT_POSSIBLE };
    }
    const len = videoLength(project);
    const range = timeRange(e, overlay.start, overlay.end, len);
    if ("refused" in range) {
      return { refused: range.refused };
    }
    const summary = `${e.text} shows from ${fmtClock(range.start)} to ${fmtClock(range.end)}`;
    return {
      change: {
        type: "text_time",
        summary,
        overlayId: overlay.id,
        start: range.start,
        end: range.end,
      },
    };
  }

  const t = overlay.text.slice(0, 40);
  const summary = `Remove the words "${t}"`;
  return {
    change: {
      type: "delete_text",
      summary,
      overlayId: overlay.id,
    },
  };
}

export function applyText(draft: VideoProject, change: TextChange): boolean {
  if (change.type === "add_text") {
    let start = change.start;
    let end = change.end;
    if (change.last !== undefined) {
      const endNow = Math.max(0, ...layoutClips(draft.clips).map((l) => l.end));
      start = Math.max(0, endNow - change.last);
      end = endNow;
    } else if (change.spans && change.spans.length > 0) {
      let minStart = Infinity;
      let maxEnd = -Infinity;
      for (const l of layoutClips(draft.clips)) {
        for (const span of change.spans) {
          if (span.assetId !== l.clip.assetId) {
            continue;
          }
          const a = Math.max(span.from, l.clip.inPoint);
          const b = Math.min(span.to, l.clip.outPoint);
          if (b - a > 0.05) {
            const pieceStart = l.start + (a - l.clip.inPoint) / l.clip.speed;
            const pieceEnd = l.start + (b - l.clip.inPoint) / l.clip.speed;
            if (pieceStart < minStart) {
              minStart = pieceStart;
            }
            if (pieceEnd > maxEnd) {
              maxEnd = pieceEnd;
            }
          }
        }
      }
      if (minStart === Infinity || maxEnd === -Infinity) {
        return false;
      }
      start = minStart;
      end = maxEnd;
    }
    const o = createTextOverlay(change.variant, start, end);
    if (change.variant === "banner") {
      stickerLook(o);
    }
    o.text = change.text;
    if (change.y !== null) {
      o.y = change.y;
    }
    if (change.tag !== undefined) {
      o.tag = change.tag;
    }
    if (change.spans && change.spans.length > 0 && change.y === 0.85) {
      o.fontSize = 0.028;
    } else if (change.small) {
      o.fontSize = 0.038;
    }
    if (o.y === 0.85) {
      const f = getFormat(draft.formatId);
      if (f.height > f.width) {
        o.y = 0.71;
      }
    } else if (o.y === 0.15 && change.variant !== "banner") {
      const f = getFormat(draft.formatId);
      if (f.height > f.width) {
        o.y = 0.2;
      }
    }
    draft.overlays.push(o);
    return true;
  }

  const index = draft.overlays.findIndex(
    (o) => o.id === change.overlayId && o.kind === "text"
  );
  if (index === -1) {
    return false;
  }
  const overlay = draft.overlays[index];

  if (change.type === "text_look") {
    Object.assign(overlay, change.set);
    if (change.tag !== undefined && overlay.kind === "text") {
      if (change.tag === null) {
        delete overlay.tag;
      } else {
        overlay.tag = change.tag;
      }
    }
    return true;
  }

  if (change.type === "text_time") {
    overlay.start = change.start;
    overlay.end = change.end;
    return true;
  }

  draft.overlays.splice(index, 1);
  return true;
}

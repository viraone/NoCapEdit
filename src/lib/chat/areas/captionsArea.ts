import type { VideoProject } from "@/lib/models/project";
import { type AreaResult, NOT_POSSIBLE, parseClock } from "@/lib/chat/areas/shared";
import { CAPTION_PRESETS } from "@/lib/captions/presets";
import { fixOverlaps, countOverlaps } from "@/lib/captions/fixOverlaps";
import { regroupCues, buildCues, CAPTION_RULES } from "@/lib/speech/captionBuilder";
import { LANGUAGES } from "@/lib/speech/languages";
import { spellCues } from "@/lib/captions/spellCues";
import { tidyCues } from "@/lib/chat/tidyCues";

export const CAPTION_TYPES: readonly string[] = [
  "caption_look",
  "caption_place",
  "caption_color",
  "caption_options",
  "fix_overlaps",
  "delete_caption",
  "remove_captions",
  "regroup_captions",
  "translate_captions",
  "original_captions",
  "respell",
  "fix_spelling",
  "tidy_captions",
];
export const CAPTION_ACTIONS: readonly string[] = ["translate_captions"];

export type CaptionsChange =
  | { type: "caption_look"; summary: string; presetId: string }
  | { type: "caption_place"; summary: string; y: number }
  | { type: "caption_color"; summary: string; textColor?: string | null; accentColor?: string | null }
  | { type: "caption_options"; summary: string; highlight?: boolean; uppercase?: boolean; emoji?: boolean; speakerColors?: boolean; maxWidth?: number }
  | { type: "fix_overlaps"; summary: string }
  | { type: "delete_caption"; summary: string; cueIds: string[] }
  | { type: "remove_captions"; summary: string }
  | { type: "regroup_captions"; summary: string; words: number }
  | { type: "translate_captions"; summary: string; to: string }
  | { type: "original_captions"; summary: string }
  | { type: "respell"; summary: string; from: string; to: string; remember?: boolean }
  | { type: "tidy_captions"; summary: string };

export function spellingSummary(from: string, to: string, remember: boolean): string {
  const base = `Spell "${to}" (not "${from}") everywhere in the captions`;
  if (remember) {
    return `${base}, and remember it for every video`;
  }
  return base;
}

const COLOUR_NAMES: Record<string, string> = {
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

function readColour(v: unknown): { ok: true; value: string | null } | { ok: false } {
  if (typeof v !== "string") {
    return { ok: false };
  }
  const trimmed = v.trim().toLowerCase();
  if (trimmed === "default") {
    return { ok: true, value: null };
  }
  if (COLOUR_NAMES[trimmed] !== undefined) {
    return { ok: true, value: COLOUR_NAMES[trimmed] };
  }
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return { ok: true, value: trimmed.toLowerCase() };
  }
  return { ok: false };
}

export function planCaptions(project: VideoProject, e: Record<string, unknown>): AreaResult<CaptionsChange> {
  if (!CAPTION_TYPES.includes(String(e.type))) {
    return null;
  }

  const needsCues =
    e.type === "fix_overlaps" ||
    e.type === "delete_caption" ||
    e.type === "remove_captions" ||
    e.type === "regroup_captions" ||
    e.type === "translate_captions";
  if (needsCues && project.cues.length === 0) {
    return { refused: "There are no captions yet." };
  }

  if (e.type === "caption_look") {
    const look = e.look;
    if (typeof look !== "string") {
      return { refused: "There is no caption look called that." };
    }
    const id = look.trim().toLowerCase();
    const preset = CAPTION_PRESETS.find((p) => p.id === id);
    if (!preset) {
      return { refused: "There is no caption look called that." };
    }
    if (project.subtitleStyle.presetId === id) {
      return { refused: "The captions already have that look." };
    }
    return { change: { type: "caption_look", summary: `Caption look: ${id}`, presetId: id } };
  }

  if (e.type === "caption_place") {
    let y: number | null = null;
    let summary = "";
    const where = e.where;
    const percent = e.percent;
    if (where === "top") {
      y = 0.14;
      summary = "Captions at the top";
    } else if (where === "middle") {
      y = 0.5;
      summary = "Captions at the middle";
    } else if (where === "bottom") {
      y = 0.8;
      summary = "Captions at the bottom";
    } else if (typeof percent === "number" && percent >= 5 && percent <= 95) {
      y = percent / 100;
      summary = `Captions ${percent}% down the picture`;
    }
    if (y === null) {
      return { refused: NOT_POSSIBLE };
    }
    if (Math.abs(y - project.subtitleStyle.y) < 0.01) {
      return { refused: "The captions are already there." };
    }
    return { change: { type: "caption_place", summary, y } };
  }

  if (e.type === "caption_color") {
    const textGiven = e.text !== undefined;
    const accentGiven = e.accent !== undefined;
    if (!textGiven && !accentGiven) {
      return { refused: NOT_POSSIBLE };
    }
    const change: { type: "caption_color"; summary: string; textColor?: string | null; accentColor?: string | null } = {
      type: "caption_color",
      summary: "Caption colours changed",
    };
    if (textGiven) {
      const parsed = readColour(e.text);
      if (!parsed.ok) {
        return { refused: "Use a colour name or a code like #ffcc00." };
      }
      change.textColor = parsed.value;
    }
    if (accentGiven) {
      const parsed = readColour(e.accent);
      if (!parsed.ok) {
        return { refused: "Use a colour name or a code like #ffcc00." };
      }
      change.accentColor = parsed.value;
    }
    return { change };
  }

  if (e.type === "caption_options") {
    const change: {
      type: "caption_options";
      summary: string;
      highlight?: boolean;
      uppercase?: boolean;
      emoji?: boolean;
      speakerColors?: boolean;
      maxWidth?: number;
    } = {
      type: "caption_options",
      summary: "Caption settings changed",
    };
    let any = false;
    if (e.highlight !== undefined) {
      if (typeof e.highlight !== "boolean") {
        return { refused: NOT_POSSIBLE };
      }
      change.highlight = e.highlight;
      any = true;
    }
    if (e.uppercase !== undefined) {
      if (typeof e.uppercase !== "boolean") {
        return { refused: NOT_POSSIBLE };
      }
      change.uppercase = e.uppercase;
      any = true;
    }
    if (e.emoji !== undefined) {
      if (typeof e.emoji !== "boolean") {
        return { refused: NOT_POSSIBLE };
      }
      change.emoji = e.emoji;
      any = true;
    }
    if (e.speakerColors !== undefined) {
      if (typeof e.speakerColors !== "boolean") {
        return { refused: NOT_POSSIBLE };
      }
      change.speakerColors = e.speakerColors;
      any = true;
    }
    if (e.width !== undefined) {
      if (e.width === "narrow") {
        change.maxWidth = 0.6;
      } else if (e.width === "normal") {
        change.maxWidth = 0.86;
      } else if (e.width === "wide") {
        change.maxWidth = 1;
      } else {
        return { refused: NOT_POSSIBLE };
      }
      any = true;
    }
    if (!any) {
      return { refused: NOT_POSSIBLE };
    }
    return { change };
  }

  if (e.type === "fix_overlaps") {
    const n = countOverlaps(project.cues);
    if (n === 0) {
      return { refused: "No captions overlap." };
    }
    return { change: { type: "fix_overlaps", summary: `Fix ${n} overlapping caption${n === 1 ? "" : "s"}` } };
  }

  if (e.type === "delete_caption") {
    const time = parseClock(e.at);
    if (time === null) {
      return { refused: NOT_POSSIBLE };
    }
    let nearest = project.cues[0];
    let best = Math.abs(nearest.start - time);
    for (const c of project.cues) {
      const d = Math.abs(c.start - time);
      if (d < best) {
        best = d;
        nearest = c;
      }
    }
    if (best > 0.6) {
      return { refused: "There is no caption at that time." };
    }
    const text = nearest.text.length > 40 ? nearest.text.slice(0, 40) : nearest.text;
    return { change: { type: "delete_caption", summary: `Delete the caption "${text}"`, cueIds: [nearest.id] } };
  }

  if (e.type === "remove_captions") {
    return { change: { type: "remove_captions", summary: "Remove all the captions" } };
  }

  if (e.type === "regroup_captions") {
    const words = e.words;
    if (typeof words !== "number" || !Number.isInteger(words) || words < 1 || words > 8) {
      return { refused: "Captions can have 1 to 8 words each." };
    }
    const hasWords = project.cues.some((c) => c.words && c.words.length > 0);
    if (!hasWords) {
      return { refused: "These captions have no word timings. Make captions again first." };
    }
    return { change: { type: "regroup_captions", summary: `Captions of ${words} word${words === 1 ? "" : "s"}`, words } };
  }

  if (e.type === "translate_captions") {
    const to = e.to;
    if (typeof to !== "string") {
      return { refused: "That language is not available." };
    }
    const needle = to.trim().toLowerCase();
    const lang = LANGUAGES.find(
      (l) => l.code.toLowerCase() === needle || l.name.toLowerCase() === needle
    );
    if (!lang) {
      return { refused: "That language is not available." };
    }
    return { change: { type: "translate_captions", summary: `Translate the captions to ${lang.name}`, to: lang.code } };
  }

  if (e.type === "original_captions") {
    if (!project.captions.showTranslated) {
      return { refused: "The captions already show the original words." };
    }
    return { change: { type: "original_captions", summary: "Show the original captions" } };
  }

  if (e.type === "respell" || e.type === "fix_spelling") {
    const fromRaw = e.from;
    const toRaw = e.to;
    if (typeof fromRaw !== "string" || typeof toRaw !== "string") {
      return { refused: "Say the wrong spelling and the right one." };
    }
    const from = fromRaw.trim().replace(/\s+/g, " ");
    const to = toRaw.trim().replace(/\s+/g, " ");
    if (from === "" || to === "") {
      return { refused: "Say the wrong spelling and the right one." };
    }
    if (from.length > 60 || to.length > 60) {
      return { refused: "Say the wrong spelling and the right one." };
    }
    if (from === to) {
      return { refused: "Both spellings are the same." };
    }
    const remember = e.remember === true;
    if (project.cues.length > 0 && !remember) {
      const probe = spellCues(project.cues, [{ from, to }], { exact: true });
      if (probe.changed === 0) {
        return { refused: `No caption has the spelling "${from}", so there is nothing to change.` };
      }
    }
    return {
      change: {
        type: "respell",
        summary: spellingSummary(from, to, remember),
        from,
        to,
        ...(remember ? { remember: true } : {}),
      },
    };
  }

  if (e.type === "tidy_captions") {
    return {
      change: {
        type: "tidy_captions",
        summary: "Tidy the captions (whole numbers, capital letters, no one-word flashes)",
      },
    };
  }

  return null;
}

export function applyCaptions(draft: VideoProject, change: CaptionsChange): boolean {
  if (change.type === "caption_look") {
    draft.subtitleStyle = { ...draft.subtitleStyle, presetId: change.presetId };
    return true;
  }
  if (change.type === "caption_place") {
    draft.subtitleStyle = { ...draft.subtitleStyle, y: change.y };
    return true;
  }
  if (change.type === "caption_color") {
    if (change.textColor !== undefined) {
      draft.subtitleStyle.textColor = change.textColor;
    }
    if (change.accentColor !== undefined) {
      draft.subtitleStyle.accentColor = change.accentColor;
    }
    return true;
  }
  if (change.type === "caption_options") {
    if (change.highlight !== undefined) {
      draft.subtitleStyle.highlight = change.highlight;
    }
    if (change.uppercase !== undefined) {
      draft.subtitleStyle.uppercase = change.uppercase;
    }
    if (change.emoji !== undefined) {
      draft.subtitleStyle.emoji = change.emoji;
    }
    if (change.speakerColors !== undefined) {
      draft.subtitleStyle.speakerColors = change.speakerColors;
    }
    if (change.maxWidth !== undefined) {
      draft.subtitleStyle.maxWidth = change.maxWidth;
    }
    return true;
  }
  if (change.type === "fix_overlaps") {
    draft.cues = fixOverlaps(draft.cues);
    return true;
  }
  if (change.type === "delete_caption") {
    const before = draft.cues.length;
    draft.cues = draft.cues.filter((c) => !change.cueIds.includes(c.id));
    return draft.cues.length !== before;
  }
  if (change.type === "remove_captions") {
    const had = draft.cues.length > 0;
    draft.cues = [];
    return had;
  }
  if (change.type === "regroup_captions") {
    draft.cues = regroupCues(draft.cues, (w) => buildCues(w, { ...CAPTION_RULES, maxWords: change.words }));
    return true;
  }
  if (change.type === "original_captions") {
    draft.captions.showTranslated = false;
    return true;
  }
  if (change.type === "translate_captions") {
    return false;
  }
  if (change.type === "respell") {
    const r = spellCues(draft.cues, [{ from: change.from, to: change.to }], { exact: true });
    draft.cues = r.cues;
    return r.changed > 0;
  }
  if (change.type === "tidy_captions") {
    draft.cues = tidyCues(draft.cues);
    return true;
  }
  return false;
}

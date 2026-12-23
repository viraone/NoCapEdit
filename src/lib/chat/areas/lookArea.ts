import { type VideoProject, type ClipLook } from "@/lib/models/project";
import { type AreaResult, NOT_POSSIBLE, pieceOf } from "@/lib/chat/areas/shared";

export const LOOK_TYPES: readonly string[] = ["colour_look"];

export type LookChange = {
  type: "colour_look";
  summary: string;
  clipIds: string[];
  /** added to what the piece has now */
  add: { brightness?: number; contrast?: number; saturation?: number; warmth?: number };
  /** black and white: saturation is set to 0 */
  grey?: boolean;
  /** take the colour changes off */
  reset?: boolean;
};

const LOOKS = [
  "warmer",
  "cooler",
  "brighter",
  "darker",
  "more_contrast",
  "less_contrast",
  "more_colour",
  "less_colour",
  "black_and_white",
  "normal",
] as const;

type Look = (typeof LOOKS)[number];

const AMOUNTS = ["little", "normal", "lot"] as const;

type Amount = (typeof AMOUNTS)[number];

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

const STEPS: Record<Exclude<Look, "black_and_white" | "normal">, [number, number, number]> = {
  warmer: [0.15, 0.3, 0.5],
  cooler: [-0.15, -0.3, -0.5],
  brighter: [0.04, 0.08, 0.15],
  darker: [-0.04, -0.08, -0.15],
  more_contrast: [0.08, 0.15, 0.3],
  less_contrast: [-0.08, -0.15, -0.3],
  more_colour: [0.15, 0.3, 0.6],
  less_colour: [-0.15, -0.3, -0.6],
};

const FIELD: Record<Exclude<Look, "black_and_white" | "normal">, keyof LookChange["add"]> = {
  warmer: "warmth",
  cooler: "warmth",
  brighter: "brightness",
  darker: "brightness",
  more_contrast: "contrast",
  less_contrast: "contrast",
  more_colour: "saturation",
  less_colour: "saturation",
};

const NOUN: Record<Exclude<Look, "black_and_white" | "normal">, string> = {
  warmer: "warmer",
  cooler: "cooler",
  brighter: "brighter",
  darker: "darker",
  more_contrast: "contrast",
  less_contrast: "contrast",
  more_colour: "colour",
  less_colour: "colour",
};

function amountIndex(amount: string): number {
  if (amount === "little") {
    return 0;
  }
  if (amount === "lot") {
    return 2;
  }
  return 1;
}

function qualifier(amount: Amount): string {
  if (amount === "little") {
    return "a little ";
  }
  if (amount === "lot") {
    return "much ";
  }
  return "";
}

function buildSummary(look: Look, amount: Amount, label: string): string {
  if (look === "black_and_white") {
    return `Black and white on ${label}`;
  }
  if (look === "normal") {
    return `Put the colours back to normal on ${label}`;
  }
  const noun = NOUN[look];
  if (look === "warmer" || look === "cooler" || look === "brighter" || look === "darker") {
    return `Make the colours ${qualifier(amount)}${noun} on ${label}`;
  }
  const more = look === "more_contrast" || look === "more_colour";
  const word = more ? "more" : "less";
  if (amount === "little") {
    return `A little ${word} ${noun} on ${label}`;
  }
  if (amount === "lot") {
    return `Much ${word} ${noun} on ${label}`;
  }
  return `${word[0].toUpperCase()}${word.slice(1)} ${noun} on ${label}`;
}

export function planLook(project: VideoProject, e: Record<string, unknown>): AreaResult<LookChange> {
  if (e.type !== "colour_look") {
    return null;
  }
  const look = e.look;
  if (typeof look !== "string" || !LOOKS.includes(look as Look)) {
    return { refused: NOT_POSSIBLE };
  }
  const rawAmount = e.amount === undefined ? "normal" : e.amount;
  if (typeof rawAmount !== "string" || !AMOUNTS.includes(rawAmount as Amount)) {
    return { refused: NOT_POSSIBLE };
  }
  const amount = rawAmount as Amount;
  const t = targetsOf(project, e);
  if ("refused" in t) {
    return t;
  }
  const add: LookChange["add"] = {};
  let grey = false;
  let reset = false;
  if (look === "black_and_white") {
    grey = true;
  } else if (look === "normal") {
    reset = true;
    const anyHasLook = t.clips.some((c) => {
      const clip = project.clips.find((p) => p.id === c.id);
      return clip !== undefined && clip.look !== null && clip.look !== undefined;
    });
    if (!anyHasLook) {
      return { refused: "The colours have not been changed." };
    }
  } else {
    const idx = amountIndex(amount);
    const typedLook = look as Exclude<Look, "black_and_white" | "normal">;
    add[FIELD[typedLook]] = STEPS[typedLook][idx];
  }
  return {
    change: {
      type: "colour_look",
      summary: buildSummary(look as Look, amount, t.label),
      clipIds: t.clips.map((c) => c.id),
      add,
      grey: grey || undefined,
      reset: reset || undefined,
    },
  };
}

const NEUTRAL: ClipLook = {
  lutAssetId: null,
  lutName: null,
  brightness: 0,
  contrast: 1,
  saturation: 1,
  warmth: 0,
};

function clamp(v: number, lo: number, hi: number): number {
  if (v < lo) {
    return lo;
  }
  if (v > hi) {
    return hi;
  }
  return v;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function applyLook(draft: VideoProject, change: LookChange): boolean {
  let changed = false;
  const saturationAsked = change.add.saturation !== undefined;
  for (const id of change.clipIds) {
    const clip = draft.clips.find((c) => c.id === id);
    if (!clip) {
      continue;
    }
    if (change.reset) {
      if (clip.look && clip.look.lutAssetId) {
        clip.look = {
          lutAssetId: clip.look.lutAssetId,
          lutName: clip.look.lutName,
          brightness: 0,
          contrast: 1,
          saturation: 1,
          warmth: 0,
        };
      } else {
        clip.look = null;
      }
      changed = true;
      continue;
    }
    const base = clip.look ?? NEUTRAL;
    const wasGrey = base.saturation === 0;
    const brightness = round2(clamp(base.brightness + (change.add.brightness ?? 0), -1, 1));
    const contrast = round2(clamp(base.contrast + (change.add.contrast ?? 0), 0, 2));
    const warmth = round2(clamp((base.warmth ?? 0) + (change.add.warmth ?? 0), -1, 1));
    let saturation = round2(clamp(base.saturation + (change.add.saturation ?? 0), 0, 3));
    if (change.grey) {
      saturation = 0;
    } else if (wasGrey && !saturationAsked) {
      saturation = 0;
    }
    clip.look = {
      lutAssetId: base.lutAssetId,
      lutName: base.lutName,
      brightness,
      contrast,
      saturation,
      warmth,
    };
    changed = true;
  }
  return changed;
}

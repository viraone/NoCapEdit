import { defaultEdit, type MomentEdit } from "@/lib/recap/momentEdits";
import type { Cue, Range } from "@/lib/recap/trailerRanges";
import { parseEndLayout, type EndLayout } from "@/lib/recap/endLayout";

export type TrailerLength = 0 | 15 | 30 | 45;
export const LENGTH_CHOICES: TrailerLength[] = [0, 15, 30, 45];
export const MIN_MOMENT = 3;
export const END_CARD_SECONDS = 2.5;

export interface PolishSettings {
  length: TrailerLength;
  punchy: boolean;
  evenVolume: boolean;
  punchIn: boolean;
  endCard: boolean;
  endDetails: string;
  music: boolean;
  keepMine: boolean;
  titleStyle: string;
  photosFirst: boolean;
  endStyle: string;
  endLayout: EndLayout;
}

export const DEFAULT_POLISH: PolishSettings = {
  length: 30,
  punchy: true,
  evenVolume: true,
  punchIn: true,
  endCard: true,
  endDetails: "",
  music: true,
  keepMine: true,
  titleStyle: "bold",
  photosFirst: false,
  endStyle: "bold",
  endLayout: {},
};

export function parsePolish(raw: string | null): PolishSettings {
  const base: PolishSettings = { ...DEFAULT_POLISH };
  if (raw === null) return base;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return base;
  }
  if (!parsed || typeof parsed !== "object") return base;
  const obj = parsed as Record<string, unknown>;

  if (typeof obj.length === "number" && (LENGTH_CHOICES as number[]).includes(obj.length)) {
    base.length = obj.length as TrailerLength;
  }
  if (typeof obj.punchy === "boolean") base.punchy = obj.punchy;
  if (typeof obj.evenVolume === "boolean") base.evenVolume = obj.evenVolume;
  if (typeof obj.punchIn === "boolean") base.punchIn = obj.punchIn;
  if (typeof obj.endCard === "boolean") base.endCard = obj.endCard;
  if (typeof obj.endDetails === "string") base.endDetails = obj.endDetails;
  if (typeof obj.music === "boolean") base.music = obj.music;
  if (typeof obj.keepMine === "boolean") base.keepMine = obj.keepMine;
  if (typeof obj.titleStyle === "string") base.titleStyle = obj.titleStyle;
  if (typeof obj.photosFirst === "boolean") base.photosFirst = obj.photosFirst;
  if (typeof obj.endStyle === "string") base.endStyle = obj.endStyle;
  base.endLayout = parseEndLayout(obj.endLayout);

  return base;
}

export function fitEditsFor<T>(settings: { length: number; keepMine: boolean }, edits: Record<string, T>): Record<string, T> {
  if (settings.length > 0 && !settings.keepMine) return {};
  return edits;
}

export function ownCutIds(keptIds: string[], edits: Record<string, unknown>): string[] {
  return keptIds.filter((id) => id in edits);
}

export const LOOK_RESET_KEY = "reelflow.recap.polish.boldDefault";

export function loadPolish(): PolishSettings {
  try {
    const raw = localStorage.getItem("reelflow.recap.polish");
    const result = parsePolish(raw);
    
    if (!localStorage.getItem(LOOK_RESET_KEY)) {
      if (raw !== null) {
        result.titleStyle = DEFAULT_POLISH.titleStyle;
        result.endStyle = DEFAULT_POLISH.endStyle;
        localStorage.setItem(LOOK_RESET_KEY, "1");
        savePolish(result);
      } else {
        localStorage.setItem(LOOK_RESET_KEY, "1");
      }
    }
    
    return result;
  } catch {
    return { ...DEFAULT_POLISH };
  }
}

export function savePolish(p: PolishSettings): void {
  try {
    localStorage.setItem("reelflow.recap.polish", JSON.stringify(p));
  } catch {
    // ignore
  }
}

export interface FitLaugh {
  id: string;
  start: number;
  end: number;
}

export function trimMoment(laugh: Range, piece: Range, cues: Cue[], seconds: number): Range {
  if (piece.end - piece.start <= seconds + 0.25) {
    return { start: piece.start, end: piece.end };
  }

  const tail = Math.max(1, Math.min(laugh.end - laugh.start, seconds * 0.35));
  let end = Math.min(piece.end, laugh.start + tail);
  let start = Math.max(piece.start, end - seconds);
  end = Math.min(piece.end, Math.max(end, start + Math.min(seconds, MIN_MOMENT)));

  const candidates = cues
    .filter((c) => c.start >= start - 0.15 && c.start <= start + 1.2 && c.start < laugh.start)
    .sort((a, b) => a.start - b.start);
  if (candidates.length > 0) {
    const c = candidates[0];
    if (end - (c.start - 0.1) >= 2.5) {
      start = Math.max(piece.start, c.start - 0.1);
    }
  }

  return { start, end };
}

function editLengthOf(edit: MomentEdit): number {
  return edit.pieces.reduce((sum, p) => sum + (p.end - p.start), 0);
}

export function fitMoments(
  kept: FitLaugh[],
  edits: Record<string, MomentEdit>,
  cues: Cue[],
  duration: number,
  target: number,
  extra: number,
  mustKeep: string | null,
): { ids: string[]; edits: Record<string, MomentEdit>; seconds: number; dropped: number } {
  if (kept.length === 0) {
    return { ids: [], edits: {}, seconds: extra, dropped: 0 };
  }

  const defaultEditFor = (laugh: FitLaugh): MomentEdit =>
    edits[laugh.id] ?? defaultEdit(laugh, cues, duration);

  if (target <= 0) {
    const ids = kept.map((k) => k.id);
    const resultEdits: Record<string, MomentEdit> = {};
    let seconds = extra;
    for (const k of kept) {
      const edit = defaultEditFor(k);
      resultEdits[k.id] = edit;
      seconds += editLengthOf(edit);
    }
    return { ids, edits: resultEdits, seconds, dropped: 0 };
  }

  const available = Math.max(MIN_MOMENT, target - extra);
  const count = Math.max(1, Math.min(kept.length, Math.floor(available / MIN_MOMENT)));

  const chosen = kept.slice(0, count);
  if (mustKeep !== null) {
    const mustIndex = kept.findIndex((k) => k.id === mustKeep);
    if (mustIndex !== -1 && !chosen.some((k) => k.id === mustKeep)) {
      chosen[chosen.length - 1] = kept[mustIndex];
    }
  }

  const chosenIds = new Set(chosen.map((k) => k.id));
  const ids = kept.filter((k) => chosenIds.has(k.id)).map((k) => k.id);

  const handEdits: Record<string, MomentEdit> = {};
  const unedited: { laugh: FitLaugh; defaultEdit: MomentEdit; defaultLen: number }[] = [];
  let remaining = available;

  for (const k of chosen) {
    if (edits[k.id]) {
      const edit = edits[k.id];
      handEdits[k.id] = edit;
      remaining -= editLengthOf(edit);
    } else {
      const def = defaultEdit(k, cues, duration);
      unedited.push({ laugh: k, defaultEdit: def, defaultLen: editLengthOf(def) });
    }
  }

  unedited.sort((a, b) => a.defaultLen - b.defaultLen);

  const resultEdits: Record<string, MomentEdit> = {};
  let seconds = extra;

  for (const k of chosen) {
    if (handEdits[k.id]) {
      resultEdits[k.id] = handEdits[k.id];
      seconds += editLengthOf(handEdits[k.id]);
    }
  }

  const howManyLeft = unedited.length;
  for (let i = 0; i < unedited.length; i++) {
    const { laugh, defaultEdit: def, defaultLen } = unedited[i];
    const howManyRemaining = howManyLeft - i;
    const share = Math.max(MIN_MOMENT, remaining / howManyRemaining);
    let piece: Range;
    let used: number;
    if (defaultLen <= share) {
      piece = { ...def.pieces[0] };
      used = defaultLen;
    } else {
      piece = trimMoment(laugh, def.pieces[0], cues, share);
      used = piece.end - piece.start;
    }
    remaining -= used;
    resultEdits[laugh.id] = { pieces: [piece] };
    seconds += used;
  }

  return { ids, edits: resultEdits, seconds, dropped: kept.length - ids.length };
}

export function punchTime(
  range: Range,
  laughs: Range[],
  cues: (Cue & { words?: { start: number; end: number }[] })[],
): number | null {
  const sorted = laughs.slice().sort((a, b) => a.start - b.start);
  const laugh = sorted.find((l) => l.start > range.start + 0.8 && l.start < range.end);
  if (!laugh) return null;

  const words: { start: number; end: number }[] = [];
  for (const cue of cues) {
    if (cue.words && cue.words.length > 0) {
      for (const w of cue.words) {
        words.push({ start: w.start, end: w.end });
      }
    } else {
      words.push({ start: cue.start, end: cue.end });
    }
  }

  let t: number | null = null;
  for (const w of words) {
    if (w.start < laugh.start && w.start >= laugh.start - 1.2) {
      if (t === null || w.start > t) t = w.start;
    }
  }
  if (t === null) t = laugh.start - 0.3;

  if (t - range.start >= 0.8 && range.end - t >= 0.8) {
    return t;
  }
  return null;
}

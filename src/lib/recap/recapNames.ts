import { DEFAULT_SHOT } from "@/lib/recap/hook";

export interface SavedRecap {
  names: Record<number, string>;
  closing: string | null;
  /** Names for the moments, keyed by the second each laugh starts at. */
  titles: Record<string, string>;
  /** Words shown at the top of the trailer's first seconds. */
  hookWords: string;
  /** Seconds of the opening shot to show, or 0 for none. */
  shotSeconds: number;
}

function emptyRecap(): SavedRecap {
  return { names: {}, closing: null, titles: {}, hookWords: "", shotSeconds: DEFAULT_SHOT };
}

export function loadRecap(projectId: string): SavedRecap {
  try {
    const raw = localStorage.getItem(`reelflow.recap.${projectId}`);
    if (!raw) return emptyRecap();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return emptyRecap();
    const names: Record<number, string> = {};
    const rawNames = parsed.names;
    if (rawNames && typeof rawNames === "object") {
      for (const key of Object.keys(rawNames)) {
        const numKey = Number(key);
        if (Number.isFinite(numKey)) {
          const val = rawNames[key];
          if (typeof val === "string") {
            names[numKey] = val;
          }
        }
      }
    }
    const closing = typeof parsed.closing === "string" ? parsed.closing : null;
    const titles: Record<string, string> = {};
    if (parsed.titles && typeof parsed.titles === "object") {
      for (const [key, val] of Object.entries(parsed.titles)) {
        if (typeof val === "string") titles[key] = val;
      }
    }
    const hookWords = typeof parsed.hookWords === "string" ? parsed.hookWords : "";
    const shotSeconds =
      typeof parsed.shotSeconds === "number" && Number.isFinite(parsed.shotSeconds) && parsed.shotSeconds >= 0 && parsed.shotSeconds <= 60
        ? parsed.shotSeconds
        : DEFAULT_SHOT;
    return { names, closing, titles, hookWords, shotSeconds };
  } catch {
    return emptyRecap();
  }
}

export function saveRecap(projectId: string, value: { names: Record<number, string>; closing: string }): void {
  const saved = loadRecap(projectId);
  write(projectId, { ...saved, names: value.names, closing: value.closing });
}

/** Adds moment names to the ones already kept, leaving the rest as it was. */
export function saveTitles(projectId: string, titles: Record<string, string>): void {
  const saved = loadRecap(projectId);
  write(projectId, { ...saved, titles: { ...saved.titles, ...titles } });
}

/** Saves the hook words and opening-shot length, leaving names, closing and titles as they were. */
export function saveHook(projectId: string, value: { hookWords: string; shotSeconds: number }): void {
  write(projectId, { ...loadRecap(projectId), hookWords: value.hookWords, shotSeconds: value.shotSeconds });
}

function write(projectId: string, value: SavedRecap): void {
  try {
    localStorage.setItem(`reelflow.recap.${projectId}`, JSON.stringify(value));
  } catch {
    // ignore
  }
}

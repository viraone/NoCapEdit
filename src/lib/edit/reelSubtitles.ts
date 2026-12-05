import type { CaptionSettings, VideoProject, Clip } from "@/lib/models/project";

export type ScanFound = "yes" | "unsure" | "no";

export interface ReelSubtitleMemory {
  sig: string;
  found: ScanFound | null;
  choice: boolean | null;
}

const STORAGE_KEY = "reelflow.reelSubtitles";
const MAX_PROJECTS = 100;

export function clipsSignature(clips: Clip[]): string {
  return clips.map((c) => `${c.assetId}:${c.inPoint}:${c.outPoint}`).join("|");
}

function readStore(): Record<string, ReelSubtitleMemory> {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") return parsed as Record<string, ReelSubtitleMemory>;
    return {};
  } catch {
    return {};
  }
}

function writeStore(store: Record<string, ReelSubtitleMemory>): void {
  try {
    if (typeof localStorage === "undefined") return;
    const keys = Object.keys(store);
    if (keys.length > MAX_PROJECTS) {
      const toDrop = keys.slice(0, keys.length - MAX_PROJECTS);
      for (const k of toDrop) delete store[k];
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // never throws
  }
}

function normalizeFound(v: unknown): ScanFound | null {
  return v === "yes" || v === "unsure" || v === "no" ? v : null;
}

function normalizeChoice(v: unknown): boolean | null {
  return typeof v === "boolean" ? v : null;
}

export function readMemory(projectId: string, sig: string): ReelSubtitleMemory {
  const store = readStore();
  const entry = store[projectId];
  if (!entry || entry.sig !== sig) {
    return { sig, found: null, choice: null };
  }
  return { sig, found: normalizeFound(entry.found), choice: normalizeChoice(entry.choice) };
}

export function saveFound(projectId: string, sig: string, found: ScanFound): void {
  try {
    const store = readStore();
    const existing = store[projectId];
    const keepChoice = existing && existing.sig === sig ? normalizeChoice(existing.choice) : null;
    store[projectId] = { sig, found: normalizeFound(found), choice: keepChoice };
    writeStore(store);
  } catch {
    // never throws
  }
}

export function saveChoice(projectId: string, sig: string, choice: boolean): void {
  try {
    const store = readStore();
    const existing = store[projectId];
    const keepFound = existing && existing.sig === sig ? normalizeFound(existing.found) : null;
    store[projectId] = { sig, found: keepFound, choice: normalizeChoice(choice) };
    writeStore(store);
  } catch {
    // never throws
  }
}

export function wantsSubtitles(memory: ReelSubtitleMemory): boolean | null {
  if (memory.choice !== null) return memory.choice;
  if (memory.found === "yes") return false;
  return null;
}

export function shouldAskUser(memory: ReelSubtitleMemory): boolean {
  return memory.found === "yes" && memory.choice === null;
}

export function reelCaptionSettings(
  source: Pick<VideoProject, "id" | "clips" | "captions">
): CaptionSettings {
  const copy: CaptionSettings = { ...source.captions };
  const sig = clipsSignature(source.clips);
  const memory = readMemory(source.id, sig);
  const wants = wantsSubtitles(memory);
  if (wants !== null) {
    copy.visible = wants;
  }
  return copy;
}

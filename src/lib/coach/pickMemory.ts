import type { BestPart } from "@/lib/chat/chatBridge";

export type SavedPick = {
  snapshot: string;
  answer: BestPart;
  spans: { start: number; end: number }[] | null;
  lines: { start: number; end: number; text: string; words?: { start: number; end: number; text: string }[] }[];
  videoSeconds: number;
};

export const PICK_SAVED_EVENT = "nocap:pick-saved";

const STORAGE_KEY = "nocap.coachPick";
const MAX_PROJECTS = 20;

function readStore(): Record<string, SavedPick> {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") return parsed as Record<string, SavedPick>;
    return {};
  } catch {
    return {};
  }
}

function writeStore(store: Record<string, SavedPick>): void {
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

function isNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function isValidPick(saved: SavedPick): boolean {
  if (!saved || typeof saved !== "object") return false;
  if (typeof saved.snapshot !== "string") return false;
  if (!saved.answer || typeof saved.answer !== "object") return false;
  if (!Array.isArray(saved.answer.pieces) || saved.answer.pieces.length === 0) return false;
  for (const p of saved.answer.pieces) {
    if (!p || typeof p !== "object") return false;
    if (!isNum(p.start) || !isNum(p.end)) return false;
  }
  if (saved.spans !== null) {
    if (!Array.isArray(saved.spans)) return false;
    if (saved.spans.length !== saved.answer.pieces.length) return false;
    for (const s of saved.spans) {
      if (!s || typeof s !== "object") return false;
      if (!isNum(s.start) || !isNum(s.end)) return false;
    }
  }
  if (!Array.isArray(saved.lines)) return false;
  if (!isNum(saved.videoSeconds)) return false;
  return true;
}

export function savePick(projectId: string, saved: SavedPick): void {
  try {
    const store = readStore();
    // Remove existing entry so re-insert moves it to the end (most recent)
    delete store[projectId];
    store[projectId] = saved;
    writeStore(store);
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new Event(PICK_SAVED_EVENT));
    }
  } catch {
    // never throws
  }
}

export function loadPick(projectId: string, snapshot: string): SavedPick | null {
  const store = readStore();
  const entry = store[projectId];
  if (!entry) return null;
  if (entry.snapshot !== snapshot) return null;
  if (!isValidPick(entry)) return null;
  return entry;
}

export function forgetPick(projectId: string): void {
  try {
    const store = readStore();
    delete store[projectId];
    writeStore(store);
  } catch {
    // never throws
  }
}

export function sourceWords(project: { id: string; clips: { assetId: string }[] }): { assetId: string; videoSeconds: number; words: { text: string; start: number; end: number }[] } | null {
  try {
    const store = readStore();
    const entry = store[project.id];
    if (!entry) return null;
    if (!isValidPick(entry)) return null;

    const snapshot = entry.snapshot;
    if (snapshot.includes("|")) return null;

    const parts = snapshot.split(":");
    if (parts.length < 4) return null;

    // assetId is everything before the last three parts
    const lastThree = parts.slice(-3);
    const assetId = parts.slice(0, parts.length - 3).join(":");

    if (lastThree[0] !== "0") return null;
    if (!isNum(Number(lastThree[1]))) return null;
    if (lastThree[2] !== "1") return null;

    if (project.clips.length === 0) return null;
    for (const clip of project.clips) {
      if (clip.assetId !== assetId) return null;
    }

    const words: { text: string; start: number; end: number }[] = [];
    for (const line of entry.lines) {
      if (line.words) {
        for (const w of line.words) {
          words.push({ text: w.text, start: w.start, end: w.end });
        }
      }
    }

    if (words.length === 0) return null;

    return {
      assetId,
      videoSeconds: entry.videoSeconds,
      words
    };
  } catch {
    return null;
  }
}


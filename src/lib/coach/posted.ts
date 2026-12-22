import { create } from "zustand";

export type PostedMap = Record<string, number>;

const STORAGE_KEY = "reelflow.tiktokPosted";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function defaultStorage(): Pick<Storage, "getItem" | "setItem"> | undefined {
  if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  return undefined;
}

export function readPosted(storage?: Pick<Storage, "getItem">): PostedMap {
  const store = storage ?? defaultStorage();
  if (!store) return {};
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const result: PostedMap = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "number" && Number.isFinite(value) && value > 0) {
        result[key] = value;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function writePosted(map: PostedMap, storage?: Pick<Storage, "setItem">): void {
  const target = storage ?? defaultStorage();
  if (!target) return;
  try {
    target.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota / unavailable storage
  }
}

export function daysSince(at: number, now: number): number {
  const atDate = new Date(at);
  const nowDate = new Date(now);
  const atDay = new Date(atDate.getFullYear(), atDate.getMonth(), atDate.getDate()).getTime();
  const nowDay = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  const diff = Math.floor((nowDay - atDay) / 86400000);
  return Math.max(0, diff);
}

export function postedLabel(at: number, now: number): string {
  const days = daysSince(at, now);
  if (days === 0) return "Posted today";
  if (days === 1) return "Posted yesterday";
  const atDate = new Date(at);
  const nowDate = new Date(now);
  const month = MONTHS[atDate.getMonth()];
  const day = atDate.getDate();
  if (atDate.getFullYear() !== nowDate.getFullYear()) {
    return `Posted on ${month} ${day}, ${atDate.getFullYear()}`;
  }
  return `Posted on ${month} ${day}`;
}

export const usePosted = create<{
  posted: PostedMap;
  mark: (projectId: string, at: number) => void;
  unmark: (projectId: string) => void;
}>((set, get) => ({
  posted: readPosted(),
  mark: (projectId: string, at: number) => {
    const next = { ...get().posted, [projectId]: at };
    set({ posted: next });
    writePosted(next);
  },
  unmark: (projectId: string) => {
    const next = { ...get().posted };
    delete next[projectId];
    set({ posted: next });
    writePosted(next);
  },
}));

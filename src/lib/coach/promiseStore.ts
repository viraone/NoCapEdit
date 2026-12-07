import { create } from "zustand";

interface PromiseEntry {
  promise?: string;
  openingKey?: string;
}

interface PromiseState {
  byProject: Record<string, PromiseEntry>;
  setPromise(projectId: string, promise: string): void;
  lockOpening(projectId: string, openingKey: string): void;
  unlockOpening(projectId: string): void;
}

const STORAGE_KEY = "nocap-coach-promise";

function loadFromStorage(): Record<string, PromiseEntry> {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
    const result: Record<string, PromiseEntry> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value !== "object" || value === null || Array.isArray(value)) continue;
      const entry = value as Record<string, unknown>;
      const clean: PromiseEntry = {};
      if (typeof entry.promise === "string") clean.promise = entry.promise;
      if (typeof entry.openingKey === "string") clean.openingKey = entry.openingKey;
      if (clean.promise !== undefined || clean.openingKey !== undefined) {
        result[key] = clean;
      }
    }
    return result;
  } catch {
    return {};
  }
}

function saveToStorage(byProject: Record<string, PromiseEntry>): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(byProject));
  } catch {
    // ignore
  }
}

export const usePromise = create<PromiseState>((set, get) => ({
  byProject: loadFromStorage(),

  setPromise(projectId: string, promise: string): void {
    const trimmed = promise.trim();
    const current = get().byProject;
    const entry = current[projectId] ?? {};
    let updated: PromiseEntry;
    if (trimmed === "") {
      updated = { ...entry };
      delete updated.promise;
    } else {
      updated = { ...entry, promise: trimmed };
    }
    const next = { ...current, [projectId]: updated };
    set({ byProject: next });
    saveToStorage(next);
  },

  lockOpening(projectId: string, openingKey: string): void {
    const current = get().byProject;
    const entry = current[projectId] ?? {};
    const updated: PromiseEntry = { ...entry, openingKey };
    const next = { ...current, [projectId]: updated };
    set({ byProject: next });
    saveToStorage(next);
  },

  unlockOpening(projectId: string): void {
    const current = get().byProject;
    const entry = current[projectId];
    if (!entry) return;
    const updated: PromiseEntry = { ...entry };
    delete updated.openingKey;
    const next = { ...current, [projectId]: updated };
    set({ byProject: next });
    saveToStorage(next);
  },
}));

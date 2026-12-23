import { validModel } from "@/lib/ai/keyProviders";

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void };

const RECENTS_KEY = "nocap.aiModelRecents.v1";
const FACTS_KEY = "nocap.aiModelFacts.v1";
const PICTURE_KEY = "nocap.aiPictureModel.v1";

function defaultStore(): Store | null {
  try {
    if (typeof localStorage !== "undefined") {
      return localStorage;
    }
  } catch {
    // ignore
  }
  return null;
}

export function recentModels(store: Store | null = defaultStore()): string[] {
  if (!store) return [];
  try {
    const raw = store.getItem(RECENTS_KEY);
    if (raw === null) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item !== "string") continue;
      if (!validModel("openrouter", item)) continue;
      if (out.includes(item)) continue;
      out.push(item);
      if (out.length >= 5) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function rememberModel(id: string, store: Store | null = defaultStore()): void {
  if (!store) return;
  if (!validModel("openrouter", id)) return;
  try {
    const current = recentModels(store);
    const next = [id, ...current.filter((x) => x !== id)].slice(0, 5);
    store.setItem(RECENTS_KEY, JSON.stringify(next));
  } catch {
    // never throws
  }
}

export function modelSees(id: string, store: Store | null = defaultStore()): boolean | null {
  if (!store) return null;
  try {
    const raw = store.getItem(FACTS_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const obj = parsed as Record<string, unknown>;
    if (!Object.prototype.hasOwnProperty.call(obj, id)) return null;
    const value = obj[id];
    if (typeof value !== "boolean") return null;
    return value;
  } catch {
    return null;
  }
}

export function noteModelSees(
  id: string,
  pictures: boolean,
  store: Store | null = defaultStore(),
): void {
  if (!store) return;
  if (!validModel("openrouter", id)) return;
  try {
    const raw = store.getItem(FACTS_KEY);
    let parsed: unknown = null;
    if (raw !== null) {
      parsed = JSON.parse(raw);
    }
    const source: Record<string, unknown> =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    const out: Record<string, boolean> = {};
    for (const [key, value] of Object.entries(source)) {
      if (typeof value !== "boolean") continue;
      if (!validModel("openrouter", key)) continue;
      out[key] = value;
    }
    delete out[id];
    out[id] = pictures;
    const keys = Object.keys(out);
    if (keys.length > 30) {
      const drop = keys.slice(0, keys.length - 30);
      for (const key of drop) {
        delete out[key];
      }
    }
    store.setItem(FACTS_KEY, JSON.stringify(out));
  } catch {
    // never throws
  }
}

export function pictureModel(store: Store | null = defaultStore()): string | null {
  if (!store) return null;
  try {
    const raw = store.getItem(PICTURE_KEY);
    if (raw === null) return null;
    if (raw === "") return null;
    if (!validModel("openrouter", raw)) return null;
    return raw;
  } catch {
    return null;
  }
}

export function setPictureModel(id: string | null, store: Store | null = defaultStore()): void {
  if (!store) return;
  try {
    if (id === null) {
      store.setItem(PICTURE_KEY, "");
      return;
    }
    if (!validModel("openrouter", id)) return;
    store.setItem(PICTURE_KEY, id);
  } catch {
    // never throws
  }
}

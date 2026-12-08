export const TIKTOK_FACTS_LINE = "AUDIENCE: TikTok";

const KEY = "reelflow.tiktokSources";

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void };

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

export function tiktokSources(store: Store | null = defaultStore()): string[] {
  if (!store) return [];
  try {
    const raw = store.getItem(KEY);
    if (raw === null) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    if (!parsed.every((x) => typeof x === "string")) return [];
    return parsed as string[];
  } catch {
    return [];
  }
}

export function rememberTikTok(id: string, on: boolean, store: Store | null = defaultStore()): void {
  if (!store) return;
  try {
    const current = tiktokSources(store);
    let next: string[];
    if (on) {
      if (current.includes(id)) {
        next = current;
      } else {
        next = [...current, id];
      }
    } else {
      next = current.filter((x) => x !== id);
    }
    store.setItem(KEY, JSON.stringify(next));
  } catch {
    // never throws
  }
}

export function isTikTok(
  project: { id: string; formatId?: string; reel?: { platform?: "tiktok" } | null } | null | undefined,
  store: Store | null = defaultStore(),
): boolean {
  if (!project) return false;
  if (project.reel) {
    return project.reel.platform === "tiktok";
  }
  if (project.formatId === "tiktok") return true;
  return tiktokSources(store).includes(project.id);
}

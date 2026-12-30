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

const CHOICE_KEY = "reelflow.coachChoice";

export type CoachKind = "tiktok" | "instagram";

/** The coach picked for each video on the top bar's switch. A pick wins over every other sign. */
export function coachChoices(store: Store | null = defaultStore()): Record<string, CoachKind> {
  if (!store) return {};
  try {
    const parsed: unknown = JSON.parse(store.getItem(CHOICE_KEY) ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, CoachKind> = {};
    for (const [id, kind] of Object.entries(parsed)) {
      if (kind === "tiktok" || kind === "instagram") out[id] = kind;
    }
    return out;
  } catch {
    return {};
  }
}

export function chooseCoach(id: string, kind: CoachKind, store: Store | null = defaultStore()): void {
  if (!store) return;
  try {
    store.setItem(CHOICE_KEY, JSON.stringify({ ...coachChoices(store), [id]: kind }));
  } catch {
    // never throws
  }
}

export function isTikTok(
  project: { id: string; formatId?: string; reel?: { platform?: "tiktok" } | null } | null | undefined,
  store: Store | null = defaultStore(),
): boolean {
  if (typeof window !== "undefined" && !window.nocapDesktop) return false;
  if (!project) return false;
  const choices = coachChoices(store);
  if (Object.prototype.hasOwnProperty.call(choices, project.id)) {
    return choices[project.id] === "tiktok";
  }
  if (project.reel) {
    return project.reel.platform === "tiktok";
  }
  if (project.formatId === "tiktok") return true;
  return tiktokSources(store).includes(project.id);
}

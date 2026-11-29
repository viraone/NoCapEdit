import type { Laugh } from "@/lib/recap/findLaughs";
import type { MomentEdit } from "@/lib/recap/momentEdits";

export interface RecapSession {
  key: string;
  laughs: Laugh[];
  kept: string[];
  edits: Record<string, MomentEdit>;
  opensWith: string | null;
  order?: string[];
  setAside?: Record<string, string>;
}

export interface TrailerRecord {
  id: string;
  madeAt: number;
}

export interface NamedProject {
  id: string;
  name: string;
}

export interface TrailerEntry {
  id: string;
  name: string;
  madeAt: number | null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isValidLaugh(value: unknown): value is Laugh {
  if (!value || typeof value !== "object") return false;
  const l = value as Record<string, unknown>;
  return (
    typeof l.id === "string" &&
    typeof l.clipId === "string" &&
    isFiniteNumber(l.start) &&
    isFiniteNumber(l.end) &&
    isFiniteNumber(l.score)
  );
}

function isValidEdit(value: unknown): value is MomentEdit {
  if (!value || typeof value !== "object") return false;
  const pieces = (value as Record<string, unknown>).pieces;
  if (!Array.isArray(pieces) || pieces.length === 0) return false;
  for (const piece of pieces) {
    if (!piece || typeof piece !== "object") return false;
    const p = piece as Record<string, unknown>;
    if (!isFiniteNumber(p.start) || !isFiniteNumber(p.end) || (p.end as number) <= (p.start as number)) {
      return false;
    }
  }
  return true;
}

export function parseSession(raw: string | null): RecapSession | null {
  if (raw === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const obj = parsed as Record<string, unknown>;
  if (typeof obj.key !== "string" || obj.key.length === 0) return null;
  if (!Array.isArray(obj.laughs)) return null;

  const laughs: Laugh[] = [];
  for (const item of obj.laughs) {
    if (isValidLaugh(item)) laughs.push(item);
  }
  const laughIds = new Set(laughs.map((l) => l.id));

  let kept: string[] = [];
  if (Array.isArray(obj.kept)) {
    kept = obj.kept.filter((id): id is string => typeof id === "string" && laughIds.has(id));
  }

  const edits: Record<string, MomentEdit> = {};
  if (obj.edits && typeof obj.edits === "object") {
    for (const [id, value] of Object.entries(obj.edits as Record<string, unknown>)) {
      if (laughIds.has(id) && isValidEdit(value)) {
        edits[id] = value;
      }
    }
  }

  const opensWith =
    typeof obj.opensWith === "string" && laughIds.has(obj.opensWith) ? obj.opensWith : null;

  let order: string[] = [];
  if (Array.isArray(obj.order)) {
    order = obj.order.filter((id): id is string => typeof id === "string" && laughIds.has(id));
  }

  const setAside: Record<string, string> = {};
  if (obj.setAside && typeof obj.setAside === "object" && !Array.isArray(obj.setAside)) {
    for (const [id, value] of Object.entries(obj.setAside as Record<string, unknown>)) {
      if (laughIds.has(id) && typeof value === "string") {
        setAside[id] = value;
      }
    }
  }

  const session: RecapSession = { key: obj.key, laughs, kept, edits, opensWith };
  if (order.length) session.order = order;
  if (Object.keys(setAside).length) session.setAside = setAside;
  return session;
}

export function loadSession(projectId: string): RecapSession | null {
  try {
    const raw = localStorage.getItem(`reelflow.recap.session.${projectId}`);
    return parseSession(raw);
  } catch {
    return null;
  }
}

export function saveSession(projectId: string, session: RecapSession): void {
  try {
    localStorage.setItem(`reelflow.recap.session.${projectId}`, JSON.stringify(session));
  } catch {
    // ignore
  }
}

export function loadTrailers(sourceId: string): TrailerRecord[] {
  try {
    const raw = localStorage.getItem(`reelflow.recap.trailers.${sourceId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const records: TrailerRecord[] = [];
    for (const item of parsed) {
      if (
        item &&
        typeof item === "object" &&
        typeof (item as Record<string, unknown>).id === "string" &&
        isFiniteNumber((item as Record<string, unknown>).madeAt)
      ) {
        records.push({
          id: (item as Record<string, unknown>).id as string,
          madeAt: (item as Record<string, unknown>).madeAt as number,
        });
      }
    }
    return records;
  } catch {
    return [];
  }
}

export function recordTrailer(sourceId: string, trailerId: string, madeAt: number): void {
  try {
    const existing = loadTrailers(sourceId);
    const filtered = existing.filter((r) => r.id !== trailerId);
    const updated = [{ id: trailerId, madeAt }, ...filtered];
    localStorage.setItem(`reelflow.recap.trailers.${sourceId}`, JSON.stringify(updated));
    localStorage.setItem(`reelflow.recap.source.${trailerId}`, sourceId);
  } catch {
    // ignore
  }
}

export function recordedSource(trailerId: string): string | null {
  try {
    const raw = localStorage.getItem(`reelflow.recap.source.${trailerId}`);
    return typeof raw === "string" ? raw : null;
  } catch {
    return null;
  }
}

export function trailerSource(
  project: NamedProject,
  all: NamedProject[],
  recorded: string | null,
): NamedProject | null {
  if (recorded !== null) {
    const match = all.find((p) => p.id === recorded);
    if (match && match.id !== project.id) return match;
  }
  if (project.name.endsWith(" trailer")) {
    const base = project.name.slice(0, -" trailer".length);
    const matches = all.filter((p) => p.id !== project.id && p.name === base);
    if (matches.length === 1) return matches[0];
  }
  return null;
}

export function trailersOf(
  source: NamedProject,
  all: NamedProject[],
  recorded: TrailerRecord[],
): TrailerEntry[] {
  const allById = new Map(all.map((p) => [p.id, p]));
  const entries: TrailerEntry[] = [];
  const listed = new Set<string>();

  const valid = recorded
    .filter((r) => allById.has(r.id))
    .sort((a, b) => b.madeAt - a.madeAt);
  for (const r of valid) {
    const p = allById.get(r.id)!;
    entries.push({ id: p.id, name: p.name, madeAt: r.madeAt });
    listed.add(p.id);
  }

  const nameTaken = all.some((p) => p.id !== source.id && p.name === source.name);
  if (!nameTaken) {
    const trailerName = `${source.name} trailer`;
    for (const p of all) {
      if (p.id !== source.id && p.name === trailerName && !listed.has(p.id)) {
        entries.push({ id: p.id, name: p.name, madeAt: null });
        listed.add(p.id);
      }
    }
  }

  return entries;
}

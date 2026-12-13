import type { VideoProject } from "@/lib/models/project";
import { keepRange } from "./keepRange";

export type Part = { assetId: string; inPoint: number; outPoint: number; speed: number };
export type Section = {
  key: string;
  label: string;
  written: string;
  heard: string | null;
  ok: boolean;
  parts: Part[];
};

const STORAGE_KEY = "nocap.coachReference";
const MAX_PROJECTS = 100;
const MAX_SECTIONS = 40;

function fmt(n: number): string {
  return n.toFixed(2);
}

export function sectionParts(project: VideoProject, span: { start: number; end: number }): Part[] {
  if (!(span.end - span.start > 0.05)) return [];
  try {
    const copy = structuredClone(project);
    keepRange(copy, span.start, span.end);
    return copy.clips.map((c) => ({
      assetId: c.assetId,
      inPoint: c.inPoint,
      outPoint: c.outPoint,
      speed: c.speed ?? 1,
    }));
  } catch {
    return [];
  }
}

export function partsKey(parts: Part[]): string {
  return parts.map((p) => `${p.assetId}:${fmt(p.inPoint)}:${fmt(p.outPoint)}:${fmt(p.speed)}`).join("|");
}

export function syncReference(
  old: Section[],
  now: { label: string; written: string; parts: Part[] }[]
): Section[] {
  const oldByKey = new Map<string, Section>();
  for (const s of old) oldByKey.set(s.key, s);

  const result: Section[] = [];
  const usedKeys = new Set<string>();

  for (const entry of now) {
    if (!entry.parts || entry.parts.length === 0) continue;
    const key = partsKey(entry.parts);
    if (usedKeys.has(key)) continue;
    usedKeys.add(key);
    const prev = oldByKey.get(key);
    result.push({
      key,
      label: entry.label,
      written: entry.written,
      heard: prev ? prev.heard : null,
      ok: prev ? prev.ok : false,
      parts: entry.parts,
    });
  }

  for (const s of old) {
    if (s.ok && !usedKeys.has(s.key)) {
      result.push(s);
    }
  }

  return result.slice(0, MAX_SECTIONS);
}

function readStore(): Record<string, Section[]> {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") return parsed as Record<string, Section[]>;
    return {};
  } catch {
    return {};
  }
}

function writeStore(store: Record<string, Section[]>): void {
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

export function loadReference(projectId: string): Section[] {
  const store = readStore();
  const entry = store[projectId];
  return Array.isArray(entry) ? entry : [];
}

export function saveReference(projectId: string, sections: Section[]): void {
  try {
    const store = readStore();
    store[projectId] = sections;
    writeStore(store);
  } catch {
    // never throws
  }
}

export function setOk(sections: Section[], key: string, ok: boolean): Section[] {
  return sections.map((s) => (s.key === key ? { ...s, ok } : s));
}

export function setHeard(sections: Section[], key: string, heard: string | null): Section[] {
  return sections.map((s) => (s.key === key ? { ...s, heard } : s));
}

export function sameWords(a: string, b: string): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "")
      .trim();
  return norm(a) === norm(b);
}

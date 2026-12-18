import { useEffect, useState } from "react";
import type { ViewerAsk } from "@/lib/coach/viewerCoverage";

export interface PlaybookValues {
  hookWordsMax: number;
  extraBanned: string[];
  brandSpelling: string;
  wrongSpellings: string[];
  neverOpenOn: string[];
}

export interface PlaybookState {
  status: "off" | "missing" | "loaded" | "partial" | "empty";
  source: "playbook" | "built-in";
  values: PlaybookValues;
  stamp: string;
  problems: string[];
  viewerAsks: ViewerAsk[];
}

export const BUILT_IN_VALUES: PlaybookValues = {
  hookWordsMax: 8,
  extraBanned: [],
  brandSpelling: "",
  wrongSpellings: [],
  neverOpenOn: [],
};

export const BUILT_IN_STATE: PlaybookState = {
  status: "off",
  source: "built-in",
  values: BUILT_IN_VALUES,
  stamp: "",
  problems: [],
  viewerAsks: [],
};

const STATUSES = ["off", "missing", "loaded", "partial", "empty"];
const SOURCES = ["playbook", "built-in"];
const MAX_ITEMS = 40;
const MAX_STRING = 80;

type PlaybookBridge = { read(): Promise<PlaybookState> };

/** The desktop app's playbook reader, or null on the website. window.nocapDesktop.playbook.read(): Promise<PlaybookState> */
export function playbookBridge(): PlaybookBridge | null {
  if (typeof window === "undefined") return null;
  const desktop = (window as unknown as { nocapDesktop?: { playbook?: PlaybookBridge } }).nocapDesktop;
  return desktop?.playbook ?? null;
}

function cleanString(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.length > MAX_STRING ? value.slice(0, MAX_STRING) : value;
}

function cleanList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    if (item.length > MAX_STRING) continue;
    if (out.length >= MAX_ITEMS) break;
    out.push(item);
  }
  return out;
}

function cleanValues(raw: unknown): PlaybookValues | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  if (typeof v.hookWordsMax !== "number" || !Number.isInteger(v.hookWordsMax) || v.hookWordsMax < 3 || v.hookWordsMax > 12) return null;
  if (typeof v.brandSpelling !== "string") return null;
  if (!Array.isArray(v.extraBanned) || !Array.isArray(v.wrongSpellings) || !Array.isArray(v.neverOpenOn)) return null;
  return {
    hookWordsMax: v.hookWordsMax,
    extraBanned: cleanList(v.extraBanned),
    brandSpelling: cleanString(v.brandSpelling),
    wrongSpellings: cleanList(v.wrongSpellings),
    neverOpenOn: cleanList(v.neverOpenOn),
  };
}

function cleanState(raw: unknown): PlaybookState | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  if (typeof s.status !== "string" || !STATUSES.includes(s.status)) return null;
  if (typeof s.source !== "string" || !SOURCES.includes(s.source)) return null;
  const values = cleanValues(s.values);
  if (!values) return null;
  const stamp = cleanString(s.stamp);
  const problems = cleanList(s.problems);
  const viewerAsks = cleanViewerAsks(s.viewerAsks);
  return { status: s.status as PlaybookState["status"], source: s.source as PlaybookState["source"], values, stamp, problems, viewerAsks };
}

function cleanViewerAsks(value: unknown): ViewerAsk[] {
  if (!Array.isArray(value)) return [];
  const out: ViewerAsk[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const a = item as Record<string, unknown>;
    if (typeof a.ask !== "string" || a.ask.length === 0) continue;
    if (!Array.isArray(a.words)) continue;
    const words: string[] = [];
    for (const w of a.words) {
      if (typeof w === "string") words.push(w);
    }
    out.push({ ask: a.ask, words });
    if (out.length >= 8) break;
  }
  return out;
}

let cached: PlaybookState | null = null;
let pending: Promise<PlaybookState> | null = null;

/** Reads once per page load (module cache; a failed read stays BUILT_IN_STATE). Never throws. */
export function loadPlaybook(): Promise<PlaybookState> {
  if (cached) return Promise.resolve(cached);
  if (pending) return pending;
  const bridge = playbookBridge();
  if (!bridge) {
    cached = BUILT_IN_STATE;
    return Promise.resolve(cached);
  }
  pending = bridge
    .read()
    .then((raw) => {
      cached = cleanState(raw) ?? BUILT_IN_STATE;
      return cached;
    })
    .catch(() => {
      cached = BUILT_IN_STATE;
      return cached;
    });
  return pending;
}

/** The last loaded values, or BUILT_IN_VALUES before the first load / on the website. For code that is not a React component. */
export function playbookValues(): PlaybookValues {
  return cached ? cached.values : BUILT_IN_VALUES;
}

/** React hook: returns BUILT_IN_STATE first, then the loaded state (one re-render). */
export function usePlaybook(): PlaybookState {
  const [state, setState] = useState<PlaybookState>(cached ?? BUILT_IN_STATE);
  useEffect(() => {
    let alive = true;
    loadPlaybook().then((s) => {
      if (alive) setState(s);
    });
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

/** The one line the coach shows: status "loaded" → `Playbook of ${stamp} loaded` (just "Playbook loaded" when stamp is ""); "partial" → same text plus ` (${problems.length} note${s})`; "missing" → "Playbook not found, using built-in rules"; "off" or "empty" → null. */
export function playbookLine(state: PlaybookState): string | null {
  if (state.status === "loaded" || state.status === "partial") {
    const base = state.stamp ? `Playbook of ${state.stamp} loaded` : "Playbook loaded";
    if (state.status === "partial") {
      const n = state.problems.length;
      return `${base} (${n} note${n === 1 ? "" : "s"})`;
    }
    return base;
  }
  if (state.status === "missing") return "Playbook not found, using built-in rules";
  return null;
}

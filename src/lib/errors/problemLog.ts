export interface Problem {
  at: number;
  what: string;
  message: string;
  details: Record<string, string>;
}

export const MAX_PROBLEMS = 30;

const STORAGE_KEY = "nocap.problemLog";

let inMemory: Problem[] = [];
let saveFailed = false;

function isLocalStorageAvailable(): boolean {
  try {
    return typeof globalThis !== "undefined" && !!globalThis.localStorage;
  } catch {
    return false;
  }
}

function safeGetItem(key: string): string | null {
  try {
    if (!isLocalStorageAvailable()) return null;
    return globalThis.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): boolean {
  try {
    if (!isLocalStorageAvailable()) return false;
    globalThis.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemoveItem(key: string): void {
  try {
    if (!isLocalStorageAvailable()) return;
    globalThis.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function normalizeProblem(raw: unknown): Problem | null {
  if (raw === null || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.at !== "number" || typeof obj.what !== "string" || typeof obj.message !== "string") {
    return null;
  }
  const details: Record<string, string> = {};
  if (obj.details && typeof obj.details === "object" && !Array.isArray(obj.details)) {
    const d = obj.details as Record<string, unknown>;
    for (const k of Object.keys(d)) {
      const v = d[k];
      if (typeof v === "string") {
        details[k] = v;
      }
    }
  }
  return { at: obj.at, what: obj.what, message: obj.message, details };
}

function loadFromStorage(): Problem[] {
  const raw = safeGetItem(STORAGE_KEY);
  if (raw === null) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const result: Problem[] = [];
    for (const item of parsed) {
      const p = normalizeProblem(item);
      if (p) result.push(p);
    }
    return result;
  } catch {
    return [];
  }
}

function saveToStorage(problems: Problem[]): void {
  try {
    const ok = safeSetItem(STORAGE_KEY, JSON.stringify(problems));
    saveFailed = !ok;
  } catch {
    saveFailed = true;
  }
}

function getProblems(): Problem[] {
  if (saveFailed) {
    return inMemory.slice();
  }
  const stored = loadFromStorage();
  inMemory = stored.slice();
  return stored.slice();
}

function setProblems(problems: Problem[]): void {
  inMemory = problems.slice();
  saveToStorage(inMemory);
}

const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  }
}

export function hideSecrets(text: string): string {
  let result = text;
  // Google keys: AIza followed by 10+ of A-Za-z0-9_-
  result = result.replace(/AIza[A-Za-z0-9_-]{10,}/g, "[hidden]");
  // sk- keys: sk- followed by 8+ of A-Za-z0-9_-
  result = result.replace(/sk-[A-Za-z0-9_-]{8,}/g, "[hidden]");
  // Bearer <token>
  result = result.replace(/Bearer\s+[^\s]+/g, "Bearer [hidden]");
  // URL query values for key=, api_key=, apikey=, token=, access_token=
  result = result.replace(/([?&](?:key|api_key|apikey|token|access_token)=)[^&\s]*/gi, "$1[hidden]");
  return result;
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max);
}

export function recordProblem(
  what: string,
  message: string,
  details?: Record<string, string | number | boolean | null | undefined>
): void {
  const cleanDetails: Record<string, string> = {};
  if (details) {
    for (const k of Object.keys(details)) {
      const v = details[k];
      if (v === null || v === undefined) continue;
      const str = String(v);
      if (str === "") continue;
      cleanDetails[k] = truncate(hideSecrets(str), 500);
    }
  }
  const problem: Problem = {
    at: Date.now(),
    what: hideSecrets(what),
    message: truncate(hideSecrets(message), 500),
    details: cleanDetails,
  };
  const current = getProblems();
  current.push(problem);
  while (current.length > MAX_PROBLEMS) {
    current.shift();
  }
  setProblems(current);
  notify();
}

export function readProblems(): Problem[] {
  return getProblems();
}

export function clearProblems(): void {
  inMemory = [];
  safeRemoveItem(STORAGE_KEY);
  saveFailed = false;
  notify();
}

export function subscribeProblems(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function problemCount(): number {
  return getProblems().length;
}

export function problemReport(problems: Problem[], about: string): string {
  const lines: string[] = [];
  lines.push("NoCap Edit error log");
  lines.push(about);
  lines.push("");
  if (problems.length === 0) {
    lines.push("No problems recorded.");
  } else {
    const sorted = problems.slice().sort((a, b) => b.at - a.at);
    for (const p of sorted) {
      const iso = new Date(p.at).toISOString();
      lines.push(`${iso} ${p.what}`);
      lines.push(`  ${p.message}`);
      for (const name of Object.keys(p.details)) {
        lines.push(`  ${name}: ${p.details[name]}`);
      }
    }
  }
  return lines.join("\n");
}

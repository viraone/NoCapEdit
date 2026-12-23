import type { ChatMessage } from "@/lib/chat/chatStore";

export const MAX_SAVED_MESSAGES = 80;
export const MAX_SAVED_CHARS = 300_000;
export const MAX_SAVED_PROJECTS = 40;

const INDEX_KEY = "reelflow.chatThread.index";
const KEY_PREFIX = "reelflow.chatThread.";

function safeGet(key: string): string | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

function safeRemove(key: string): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function projectKey(projectId: string): string {
  return KEY_PREFIX + projectId;
}

function readIndex(): string[] {
  const raw = safeGet(INDEX_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === "string");
  } catch {
    return [];
  }
}

function writeIndex(ids: string[]): void {
  safeSet(INDEX_KEY, JSON.stringify(ids));
}

export function packThread(messages: ChatMessage[]): string {
  if (messages.length === 0) return "";
  let kept = messages.slice(-MAX_SAVED_MESSAGES);
  let text = JSON.stringify({ v: 1, messages: kept });
  while (text.length > MAX_SAVED_CHARS && kept.length > 1) {
    kept = kept.slice(1);
    text = JSON.stringify({ v: 1, messages: kept });
  }
  return text;
}

export function unpackThread(text: string | null): ChatMessage[] {
  if (!text) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }
  if (typeof parsed !== "object" || parsed === null) return [];
  const obj = parsed as { v?: unknown; messages?: unknown };
  if (obj.v !== 1) return [];
  if (!Array.isArray(obj.messages)) return [];
  const out: ChatMessage[] = [];
  for (const item of obj.messages) {
    if (typeof item !== "object" || item === null) continue;
    const m = item as Record<string, unknown>;
    if (typeof m.id !== "number") continue;
    if (m.role !== "you" && m.role !== "ai") continue;
    if (typeof m.text !== "string") continue;
    out.push(item as ChatMessage);
  }
  return out;
}

export function saveThread(projectId: string, messages: ChatMessage[]): void {
  if (messages.length === 0) {
    forgetThread(projectId);
    return;
  }
  safeSet(projectKey(projectId), packThread(messages));
  const ids = readIndex().filter((id) => id !== projectId);
  ids.push(projectId);
  while (ids.length > MAX_SAVED_PROJECTS) {
    const dropped = ids.shift();
    if (dropped !== undefined) safeRemove(projectKey(dropped));
  }
  writeIndex(ids);
}

export function loadThread(projectId: string): ChatMessage[] {
  return unpackThread(safeGet(projectKey(projectId)));
}

export function forgetThread(projectId: string): void {
  safeRemove(projectKey(projectId));
  const ids = readIndex().filter((id) => id !== projectId);
  writeIndex(ids);
}

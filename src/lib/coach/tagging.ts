// Who a post tags. The AI never supplies an account: its words are stripped of every "@", and a comic
// is tagged only with a handle the user typed and then ticked.

export interface TagRow {
  name: string;
  handle: string;
  confirmed: boolean;
}

const KEY = "reelflow.coach.handles";
const MAX_TAGS = 20;

/** The account name in what was typed ("@Some.Comic" becomes "some.comic"), or null when it is not one. */
export function cleanHandle(raw: string): string | null {
  const name = raw.trim().replace(/^@/, "").replace(/\.+$/, "").toLowerCase();
  return /^[a-z0-9_][a-z0-9._]{0,29}$/.test(name) ? name : null;
}

/** AI-written text without any account in it. */
export function stripMentions(text: string): string {
  return text.replace(/[@＠]+[^\s,;:!?()]*/g, "").replace(/[ \t]{2,}/g, " ").replace(/ +([,.;:!?])/g, "$1").trim();
}

/** "@one @two": only ticked rows with a real account name, each once. */
export function tagLine(rows: TagRow[]): string {
  const names = rows.filter((r) => r.confirmed).map((r) => cleanHandle(r.handle));
  return [...new Set(names.filter((n): n is string => n !== null))].slice(0, MAX_TAGS).map((n) => `@${n}`).join(" ");
}

/** Handles typed before, by comic name, so they need typing once. Each still needs a new tick. */
export function savedHandles(): Record<string, string> {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return all && typeof all === "object" ? (all as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function rememberHandle(name: string, handle: string): void {
  const clean = cleanHandle(handle);
  if (!name.trim() || !clean) return;
  localStorage.setItem(KEY, JSON.stringify({ ...savedHandles(), [name.trim().toLowerCase()]: clean }));
}

/** One row per comic name (capitals do not make a second comic), none of them ticked. */
export function tagRows(names: string[], saved: Record<string, string>): TagRow[] {
  const unique = new Map<string, string>();
  for (const name of names.map((n) => n.trim()).filter(Boolean)) {
    if (!unique.has(name.toLowerCase())) unique.set(name.toLowerCase(), name);
  }
  return [...unique].map(([key, name]) => ({ name, handle: saved[key] ?? "", confirmed: false }));
}

/** What gets copied into Instagram: the words, then the ticked accounts, then the hashtags. */
export function postText(caption: string, tags: string, hashtags: string): string {
  return [caption, tags, hashtags].map((part) => part.trim()).filter(Boolean).join("\n\n");
}

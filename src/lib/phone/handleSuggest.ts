// Suggestions under "Tag people": who is listed for what is typed, and what a tap writes into the box.
// Nobody is tagged without a tap. Desktop app only; the list comes from desktop/handlesHost.mjs.

export interface Person { name: string; handle: string }
export interface HandleList { setUp: boolean; people: Person[]; problem: string }

export const SHOWN = 8;
export const MOST_TAGS = 15;

const bare = (word: string) => word.replace(/^@+/, "").toLowerCase();

/** The box split into the usernames already finished and the word still being typed ("" after a space). */
export function typed(text: string): { before: string; word: string } {
  const last = /[^\s,]*$/.exec(text)![0];
  return { before: text.slice(0, text.length - last.length), word: bare(last) };
}

/** Up to eight people not in the box yet: all of them newest first, or those matching the word being typed. */
export function suggestions(people: Person[], text: string): Person[] {
  const { before, word } = typed(text);
  const taken = new Set(before.split(/[\s,]+/).map(bare).filter(Boolean));
  if (taken.size >= MOST_TAGS) return [];
  const free = people.filter((p) => !taken.has(p.handle));
  if (!word) return free.slice(0, SHOWN);
  // Starts of the handle or of a name come before matches in the middle; the list's order holds within each.
  const rank = (p: Person) => {
    const name = p.name.toLowerCase();
    if (p.handle.startsWith(word) || name.split(/\s+/).some((part) => part.startsWith(word))) return 0;
    return p.handle.includes(word) || name.includes(word) ? 1 : 2;
  };
  return free.map((p) => ({ p, r: rank(p) })).filter((x) => x.r < 2).sort((a, b) => a.r - b.r).slice(0, SHOWN).map((x) => x.p);
}

/** The box after tapping a suggestion: it replaces the word being typed, and a space is left for the next. */
export function withHandle(text: string, handle: string): string {
  const { before } = typed(text);
  const kept = before.replace(/[\s,]+$/, "");
  return `${kept ? `${kept} ` : ""}@${handle} `;
}

/** The desktop app's list, or null on the website. */
export function handlesBridge(): { list(): Promise<HandleList> } | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { nocapDesktop?: { handles?: { list(): Promise<HandleList> } } }).nocapDesktop?.handles ?? null;
}

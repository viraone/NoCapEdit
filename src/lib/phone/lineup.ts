/** The accounts every picture post from the window starts with under Tag people. */
export const ALWAYS_TAGGED = ["dinodadcomedy", "seattlegrungecomedy", "nickrcody"];
export const ALWAYS_TAGGED_TEXT = ALWAYS_TAGGED.map((name) => `@${name}`).join(" ");

/** Where the show is, by the exact name Instagram lists. */
export const SHOW_PLACE = "Rickshaw Restaurant and Lounge";

/** What was typed, plus whichever of the usual accounts is missing from it. */
export function withAlwaysTagged(people: string): string {
  const typed = people.split(/\s+/).filter(Boolean);
  const have = new Set(typed.map((name) => name.replace(/^@/, "").toLowerCase()));
  return [...typed, ...ALWAYS_TAGGED.filter((name) => !have.has(name)).map((name) => `@${name}`)].join(" ");
}

export type LineupReply =
  | { ok: true; caption: string; count: number; noHandle: string[]; feature: string | null; headliner: string | null; stale: boolean }
  | { ok: false; reason: string };

/** The desktop app's reader of the sign-up sheet, or null on the website. */
export function lineupBridge(): { caption: () => Promise<LineupReply> } | null {
  if (typeof window === "undefined") return null;
  const desktop = (window as unknown as { nocapDesktop?: { lineup?: { caption: () => Promise<LineupReply> } } }).nocapDesktop;
  return desktop?.lineup ?? null;
}

/** What to check after the caption was filled in. */
export function lineupNote(reply: Extract<LineupReply, { ok: true }>): string {
  return [
    `${reply.count} comics from the sheet.`,
    `Feature: ${reply.feature ?? "not clear, add it"}. Headliner: ${reply.headliner ?? "not clear, add it"}.`,
    reply.noHandle.length ? `No Instagram name for: ${reply.noHandle.join(", ")}.` : "",
    reply.stale ? "The newest sign-up is over 6 days old: check this is this week's list." : "",
  ].filter(Boolean).join(" ");
}

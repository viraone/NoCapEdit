/** The accounts every picture post from the window starts with under Tag people. */
export const ALWAYS_TAGGED = ["dinodadcomedy", "seattlegrungecomedy", "nickrcody"];
// Ends in a space, so the next name typed is its own word and the saved ones are suggested.
export const ALWAYS_TAGGED_TEXT = ALWAYS_TAGGED.map((name) => `@${name} `).join("");

/** Where the show is, by the exact name Instagram lists. */
export const SHOW_PLACE = "Rickshaw Restaurant and Lounge";

/** What was typed, plus whichever of the usual accounts is missing from it. */
export function withAlwaysTagged(people: string): string {
  const typed = people.split(/\s+/).filter(Boolean);
  const have = new Set(typed.map((name) => name.replace(/^@/, "").toLowerCase()));
  return `${[...typed, ...ALWAYS_TAGGED.filter((name) => !have.has(name)).map((name) => `@${name}`)].join(" ")} `;
}

export type LineupReply =
  | { ok: true; caption: string; count: number; noHandle: string[]; changed: { sheet: string; caption: string }[]; feature: string | null; headliner: string | null; stale: boolean }
  | { ok: false; reason: string };

/** The Instagram names on the sheet, for the Story window's Mentions box. */
export type HandlesReply = { ok: true; handles: string[]; skipped: string[] } | { ok: false; reason: string };

type LineupBridge = { caption: () => Promise<LineupReply>; handles: () => Promise<HandlesReply> };

/** The desktop app's reader of the sign-up sheet, or null on the website. */
export function lineupBridge(): LineupBridge | null {
  if (typeof window === "undefined") return null;
  const desktop = (window as unknown as { nocapDesktop?: { lineup?: LineupBridge } }).nocapDesktop;
  return desktop?.lineup ?? null;
}

/** What to tell the user after the Mentions box was filled from the sheet. */
export function handlesNote(reply: Extract<HandlesReply, { ok: true }>): string {
  return [
    `${reply.handles.length} Instagram names from the sheet.`,
    reply.skipped.length ? `Not clearly a username, so left out: ${reply.skipped.join(", ")}.` : "",
  ].filter(Boolean).join(" ");
}

/** What to check after the caption was filled in. */
export function lineupNote(reply: Extract<LineupReply, { ok: true }>): string {
  const respelled = reply.changed.filter((c) => c.caption).map((c) => `${c.sheet} → ${c.caption}`);
  const leftOut = reply.changed.filter((c) => !c.caption).map((c) => c.sheet);
  return [
    `${reply.count} comics from the sheet.`,
    leftOut.length ? `LEFT OUT of the caption (the phone cannot type the name, and there is no Instagram name): ${leftOut.join(", ")}.` : "",
    respelled.length ? `Check these, the phone cannot type every letter: ${respelled.join(", ")}.` : "",
    `Feature: ${reply.feature ?? "not clear, add it"}. Headliner: ${reply.headliner ?? "not clear, add it"}.`,
    reply.noHandle.length ? `No Instagram name for: ${reply.noHandle.join(", ")}.` : "",
    reply.stale ? "The newest sign-up is over 6 days old: check this is this week's list." : "",
  ].filter(Boolean).join(" ");
}

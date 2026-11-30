// After Share is tapped: has Instagram really moved on, or has it gone? A crash takes the share
// screen away too, so that screen being gone is not enough to call something shared.
import { INSTAGRAM } from "./phone.mjs";

/** @param {string} out `pidof` output */
const pids = (out) => out.trim().split(/\s+/).filter(Boolean);

/**
 * One look after Share. "left": Instagram is the same running program, in front, and the share
 * screen is gone. "closed": it crashed or stopped. "wait": cannot tell yet (never counts as shared).
 * @param {{ nodes: { id: string }[], shareId: string, pidBefore: string, pidNow: string | null, focus: string }} seen
 *   pidBefore is "" when it was not known; pidNow is null when it could not be asked;
 *   focus is `dumpsys window` output, "" when it could not be asked.
 * @returns {"left" | "closed" | "wait"}
 */
export function afterShare({ nodes, shareId, pidBefore, pidNow, focus }) {
  if (pidNow !== null) {
    const now = pids(pidNow);
    const before = pids(pidBefore);
    // Not running, or running again as a new program.
    if (now.length === 0 || (before.length > 0 && !before.some((p) => now.includes(p)))) return "closed";
  }
  const front = focus.match(/mCurrentFocus=.*/)?.[0] ?? "";
  // Android's "keeps stopping" box.
  if (front.includes(`Application Error: ${INSTAGRAM}`)) return "closed";
  if (pidNow === null || !front.includes(`${INSTAGRAM}/`)) return "wait";
  // An unreadable screen, the share screen itself, or one of Android's crash boxes.
  if (nodes.length === 0 || nodes.some((n) => n.id === shareId || n.id.startsWith("aerr_"))) return "wait";
  return "left";
}

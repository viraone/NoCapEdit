/**
 * Lets one browser tab notice that ANOTHER tab saved or deleted a project,
 * so a stale tab does not overwrite newer work.
 */
import { uid } from "@/lib/utils/id";

const PREFIX = "nocap.mark.";

/** Per-tab memory of the mark this tab is in step with, per project. */
const known = new Map<string, string | null>();

function markKey(id: string): string {
  return `${PREFIX}${id}`;
}

/** Read the current stored mark, or null if unavailable or missing. */
function readMark(id: string): string | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage.getItem(markKey(id));
  } catch {
    return null;
  }
}

/** Write a mark; returns true when the write actually happened. */
function writeMark(id: string, mark: string): boolean {
  try {
    if (typeof localStorage === "undefined") return false;
    localStorage.setItem(markKey(id), mark);
    return true;
  } catch {
    return false;
  }
}

/** The current stored mark, or null if unavailable or missing. */
export function currentMark(id: string): string | null {
  return readMark(id);
}

/** This tab now shows what is on disk. */
export function adoptProject(id: string, mark?: string | null): void {
  if (mark === undefined) {
    known.set(id, readMark(id));
  } else {
    known.set(id, mark);
  }
}

/** True when another tab changed this project since this tab adopted it. */
export function changedElsewhere(id: string): boolean {
  if (!known.has(id)) return false;
  return readMark(id) !== known.get(id);
}

/**
 * Called on every write or delete of a project by this tab. A tab that is
 * already behind stays behind even after it writes.
 */
export function markWritten(id: string): void {
  const wasBehind = changedElsewhere(id);
  const hadAdopted = known.has(id);
  const newMark = uid("mark");
  const stored = writeMark(id, newMark);
  if (hadAdopted && !wasBehind && stored) {
    known.set(id, newMark);
  }
}

/** True when key is the mark key of that project (for the storage event). */
export function isMarkKey(key: string | null, id: string): boolean {
  return key === markKey(id);
}

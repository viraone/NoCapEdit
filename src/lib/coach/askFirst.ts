export type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const ALWAYS_RUN_KEY = "reelflow.coach.alwaysRun";

function getStore(store?: Store): Store | null {
  if (store) {
    return store;
  }
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function alwaysRun(store?: Store): boolean {
  const s = getStore(store);
  if (!s) {
    return false;
  }
  try {
    return s.getItem(ALWAYS_RUN_KEY) === "1";
  } catch {
    return false;
  }
}

export function setAlwaysRun(on: boolean, store?: Store): void {
  const s = getStore(store);
  if (!s) {
    return;
  }
  try {
    if (on) {
      s.setItem(ALWAYS_RUN_KEY, "1");
    } else {
      s.removeItem(ALWAYS_RUN_KEY);
    }
  } catch {
    // never throw
  }
}

/**
 * quiet: the panel was opened just to chat (chat-box icon), so no report is
 * offered or started. When true the result is always "none", checked first.
 */
export function autoStart(o: {
  hasClips: boolean;
  sameProject: boolean;
  status: "idle" | "measuring" | "asking" | "done" | "error";
  always: boolean;
  quiet?: boolean;
}): "run" | "ask" | "none" {
  if (o.quiet) {
    return "none";
  }
  if (!o.hasClips) {
    return "none";
  }
  if (o.sameProject && o.status !== "idle") {
    return "none";
  }
  return o.always ? "run" : "ask";
}

import type { PlannedChange } from "@/lib/chat/changeTypes";

export function rawsForChanges(
  changes: readonly PlannedChange[],
  entries: readonly unknown[],
  solo: (entry: Record<string, unknown>) => readonly PlannedChange[],
): Record<string, unknown>[] {
  const soloCache = new Map<Record<string, unknown>, readonly PlannedChange[]>();
  const claimed = new Map<Record<string, unknown>, Set<PlannedChange>>();
  const used = new Set<Record<string, unknown>>();

  const objectEntries: Record<string, unknown>[] = [];
  for (const entry of entries) {
    if (entry !== null && typeof entry === "object") {
      objectEntries.push(entry as Record<string, unknown>);
    }
  }

  const getSolo = (entry: Record<string, unknown>): readonly PlannedChange[] => {
    const cached = soloCache.get(entry);
    if (cached) {
      return cached;
    }
    let result: readonly PlannedChange[];
    try {
      result = solo(entry);
    } catch {
      result = [];
    }
    soloCache.set(entry, result);
    return result;
  };

  const getClaimed = (entry: Record<string, unknown>): Set<PlannedChange> => {
    let set = claimed.get(entry);
    if (!set) {
      set = new Set();
      claimed.set(entry, set);
    }
    return set;
  };

  const result: Record<string, unknown>[] = [];

  for (const change of changes) {
    let matched = false;

    for (const entry of objectEntries) {
      const soloChanges = getSolo(entry);
      const claimedSet = getClaimed(entry);
      for (const sc of soloChanges) {
        if (!claimedSet.has(sc) && sc.type === change.type && sc.summary === change.summary) {
          claimedSet.add(sc);
          used.add(entry);
          result.push(entry);
          matched = true;
          break;
        }
      }
      if (matched) {
        break;
      }
    }

    if (matched) {
      continue;
    }

    for (const entry of objectEntries) {
      if (used.has(entry)) {
        continue;
      }
      if (entry.type === change.type) {
        used.add(entry);
        result.push(entry);
        matched = true;
        break;
      }
    }

    if (!matched) {
      result.push({});
    }
  }

  return result;
}


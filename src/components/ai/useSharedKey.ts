"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { onWebsite } from "@/lib/chat/chatBridge";
import { subscribeSharedKey, bringOverOldKeys } from "@/lib/ai/sharedKey";
import { subscribeKey, KEY_STORAGE, loadKey, type SavedKey } from "@/lib/ai/userKey";

const noSubscription = () => () => undefined;

function subscribe(callback: () => void): () => void {
  const unsubShared = subscribeSharedKey(callback);
  const unsubUser = subscribeKey(callback);
  return () => {
    unsubShared();
    unsubUser();
  };
}

function snapshot(): string {
  try {
    return localStorage.getItem(KEY_STORAGE) ?? "";
  } catch {
    return "";
  }
}

export function useSharedKey(): { website: boolean; saved: SavedKey | null } {
  const website = useSyncExternalStore(noSubscription, onWebsite, () => false);
  const raw = useSyncExternalStore(subscribe, snapshot, () => "");
  const saved = useMemo(() => (website && raw ? loadKey() : null), [website, raw]);

  useEffect(() => {
    if (website) {
      bringOverOldKeys();
    }
  }, [website]);

  return { website, saved };
}

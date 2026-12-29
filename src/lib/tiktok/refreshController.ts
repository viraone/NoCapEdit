import { whileBusy } from "@/lib/utils/busy";
import {
  tiktokVideosBridge,
  type TiktokVideoItem,
  type TiktokVideosBridge,
  type TiktokVideosProgress,
  type TiktokVideosRefreshResult,
} from "./videosBridge";

export interface TiktokVideosSnapshot {
  available: boolean | null;
  account: string | null;
  items: TiktokVideoItem[];
  refreshing: boolean;
  progress: TiktokVideosProgress | null;
  error: string | null;
}

export interface TiktokRefreshController {
  getSnapshot(): TiktokVideosSnapshot;
  subscribe(listener: (snapshot: TiktokVideosSnapshot) => void): () => void;
  open(): Promise<void>;
  refresh(): Promise<TiktokVideosRefreshResult | null>;
  whenIdle(): Promise<void>;
  reset(): void;
}

const INITIAL_SNAPSHOT: TiktokVideosSnapshot = {
  available: null,
  account: null,
  items: [],
  refreshing: false,
  progress: null,
  error: null,
};

function visibleOnly(items: TiktokVideoItem[]): TiktokVideoItem[] {
  return items.filter((it) => !it.removed);
}

/**
 * Coordinates the TikTok videos screen across mounts/unmounts so opening the screen
 * shows saved videos immediately, refreshes automatically in the background, never
 * starts two concurrent refreshes, and preserves state when closed and reopened mid-run.
 */
export function createTiktokRefreshController(
  getBridge: () => TiktokVideosBridge | null = tiktokVideosBridge,
): TiktokRefreshController {
  let state: TiktokVideosSnapshot = { ...INITIAL_SNAPSHOT };
  const listeners = new Set<(snapshot: TiktokVideosSnapshot) => void>();
  let inFlightRefresh: Promise<TiktokVideosRefreshResult | null> | null = null;
  let openInFlight: Promise<void> | null = null;

  function setState(updater: (prev: TiktokVideosSnapshot) => TiktokVideosSnapshot): void {
    state = updater(state);
    for (const listener of listeners) {
      listener(state);
    }
  }

  function startRefresh(
    bridge: TiktokVideosBridge,
    initialProgress?: TiktokVideosProgress | null,
  ): Promise<TiktokVideosRefreshResult | null> {
    if (inFlightRefresh) return inFlightRefresh;

    setState((prev) => ({
      ...prev,
      error: null,
      refreshing: true,
      progress: initialProgress ?? { stage: "listing" },
    }));

    bridge.onProgress((p) => {
      if (!inFlightRefresh) return;
      setState((prev) => ({ ...prev, progress: p }));
    });

    inFlightRefresh = (async () => {
      try {
        return await whileBusy(async () => {
          const res = await bridge.refresh();
          setState((prev) => {
            const nextItems = res.ok
              ? visibleOnly(res.items)
              : res.items.length > 0
                ? visibleOnly(res.items)
                : prev.items;
            return {
              ...prev,
              account: res.account ?? prev.account,
              items: nextItems,
              error: !res.ok && res.error ? res.error : null,
            };
          });
          return res;
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setState((prev) => ({
          ...prev,
          error: msg,
        }));
        return null;
      } finally {
        inFlightRefresh = null;
        bridge.onProgress(null);
        setState((prev) => ({
          ...prev,
          refreshing: false,
          progress: null,
        }));
      }
    })();

    return inFlightRefresh;
  }

  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async open() {
      const bridge = getBridge();
      if (!bridge) {
        setState(() => ({
          ...INITIAL_SNAPSHOT,
          available: false,
        }));
        return;
      }

      if (inFlightRefresh) {
        setState((prev) => ({
          ...prev,
          available: true,
          refreshing: true,
          progress: prev.progress ?? { stage: "listing" },
        }));
        return;
      }

      if (openInFlight) {
        await openInFlight;
        return;
      }

      openInFlight = (async () => {
        try {
          const listRes = await bridge.list();
          const visibleItems = visibleOnly(listRes.items);
          setState((prev) => ({
            ...prev,
            available: listRes.available,
            account: listRes.account,
            items: visibleItems,
            error: listRes.available ? prev.error : null,
            refreshing: listRes.available && Boolean(listRes.refreshing),
            progress:
              listRes.available && listRes.refreshing
                ? (listRes.progress ?? { stage: "listing" })
                : null,
          }));

          if (!listRes.available) return;
          void startRefresh(bridge, listRes.progress ?? { stage: "listing" });
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          setState((prev) => ({
            ...prev,
            available: prev.items.length > 0,
            error: msg,
          }));
        } finally {
          openInFlight = null;
        }
      })();

      await openInFlight;
    },
    async refresh() {
      const bridge = getBridge();
      if (!bridge || state.available === false) return null;
      return startRefresh(bridge);
    },
    async whenIdle() {
      if (openInFlight) await openInFlight;
      if (inFlightRefresh) await inFlightRefresh;
    },
    reset() {
      inFlightRefresh = null;
      openInFlight = null;
      state = { ...INITIAL_SNAPSHOT };
      for (const listener of listeners) {
        listener(state);
      }
    },
  };
}

export const tiktokRefreshController = createTiktokRefreshController();

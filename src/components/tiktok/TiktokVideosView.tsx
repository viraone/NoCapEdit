"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Film, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatRefreshProgress } from "@/lib/tiktok/format";
import {
  tiktokVideosBridge,
  type TiktokVideoItem,
  type TiktokVideosProgress,
} from "@/lib/tiktok/videosBridge";
import { whileBusy } from "@/lib/utils/busy";
import { TiktokVideoTile } from "./TiktokVideoTile";
import { TiktokPlayerModal } from "./TiktokPlayerModal";

export function TiktokVideosView() {
  const [account, setAccount] = useState<string | null>(null);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [items, setItems] = useState<TiktokVideoItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [progress, setProgress] = useState<TiktokVideosProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<TiktokVideoItem | null>(null);

  useEffect(() => {
    const bridge = tiktokVideosBridge();
    if (!bridge) {
      Promise.resolve().then(() => setAvailable(false));
      return;
    }
    let gone = false;
    bridge.onProgress((p) => {
      if (!gone) setProgress(p);
    });
    void bridge
      .list()
      .then((res) => {
        if (gone) return;
        setAvailable(res.available);
        setAccount(res.account);
        setItems(res.items);
      })
      .catch((e) => {
        if (gone) return;
        setAvailable(false);
        setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      gone = true;
      bridge.onProgress(null);
    };
  }, []);

  const handleRefresh = useCallback(async () => {
    const bridge = tiktokVideosBridge();
    if (!bridge || refreshing) return;
    setError(null);
    setRefreshing(true);
    setProgress({ stage: "listing" });
    try {
      await whileBusy(async () => {
        const res = await bridge.refresh();
        setAccount(res.account);
        setItems(res.items);
        if (!res.ok && res.error) setError(res.error);
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRefreshing(false);
      setProgress(null);
    }
  }, [refreshing]);

  const progressText = refreshing ? formatRefreshProgress(progress) : "";

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-8 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-label-2 hover:text-white">
            <ArrowLeft size={16} /> Projects
          </Link>
          <h1 className="text-3xl font-semibold tracking-tight text-white">
            {account ? `@${account}` : "TikTok videos"}
          </h1>
        </div>
        {available && (
          <Button
            variant="primary"
            size="lg"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            data-tiktok-refresh
          >
            <RefreshCw size={18} className={refreshing ? "animate-spin" : ""} />
            {refreshing ? progressText || "Refreshing…" : "Refresh"}
          </Button>
        )}
      </header>

      {progressText && (
        <div
          data-tiktok-progress
          className="mt-5 rounded-2xl border border-sys-blue/40 bg-sys-blue/10 px-4 py-3 text-sm font-medium text-white"
        >
          {progressText}
        </div>
      )}

      {error && (
        <div
          role="alert"
          data-tiktok-error
          className="mt-5 rounded-2xl border border-sys-red/40 bg-sys-red/10 px-4 py-3 text-sm text-white"
        >
          {error}
        </div>
      )}

      {available === null ? (
        <div className="mt-8 rounded-3xl border border-sys-gray4 bg-sys-gray5 p-10 text-center text-label-3">
          Loading…
        </div>
      ) : !available ? (
        <div className="mt-8 rounded-3xl border border-sys-gray4 bg-sys-gray5 p-10 text-center text-label-2">
          TikTok videos are available only in the desktop app when a TikTok account is configured.
        </div>
      ) : items.length === 0 ? (
        <div
          data-tiktok-empty
          className="mt-8 flex flex-col items-center gap-4 rounded-3xl border border-dashed border-sys-gray4 bg-sys-gray5 p-12 text-center"
        >
          <Film size={32} className="text-label-3" />
          <div className="space-y-1">
            <p className="text-lg font-medium text-white">No TikTok videos saved yet.</p>
            <p className="text-sm text-label-2">
              Press Refresh to download public videos and view counts for @{account}.
            </p>
          </div>
          <Button variant="primary" size="lg" onClick={() => void handleRefresh()} disabled={refreshing}>
            <RefreshCw size={18} /> Refresh
          </Button>
        </div>
      ) : (
        <section
          aria-label="TikTok videos"
          data-tiktok-grid
          className="mt-6 grid gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
        >
          {items.map((item) => (
            <TiktokVideoTile key={item.id} item={item} onSelect={setSelected} />
          ))}
        </section>
      )}

      <TiktokPlayerModal item={selected} onClose={() => setSelected(null)} />
    </main>
  );
}

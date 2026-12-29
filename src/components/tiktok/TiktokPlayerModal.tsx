"use client";
import { useEffect } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatPostedDate, formatViews } from "@/lib/tiktok/format";
import { tiktokVideoSrc, type TiktokVideoItem } from "@/lib/tiktok/videosBridge";

export function TiktokPlayerModal({
  item,
  onClose,
}: {
  item: TiktokVideoItem | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, onClose]);

  if (!item) return null;

  const videoSrc = item.saved ? tiktokVideoSrc(item.id) : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Play TikTok video"
      data-tiktok-player-modal
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="card flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-sys-gray4 bg-sys-gray6 shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-sys-gray4 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2 text-sm text-label-2">
            <span>{formatViews(item.viewCount)}</span>
            <span aria-hidden>·</span>
            <span>{formatPostedDate(item.timestamp)}</span>
            {item.removed && (
              <span className="rounded-full bg-amber-500/90 px-2.5 py-0.5 text-xs font-semibold text-black">
                Not on TikTok now
              </span>
            )}
          </div>
          <Button variant="secondary" size="sm" onClick={onClose} data-tiktok-player-close>
            <X size={16} /> Close
          </Button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5 sm:flex-row">
          <div className="flex shrink-0 items-center justify-center rounded-2xl bg-black sm:w-[270px]">
            {videoSrc ? (
              <video
                key={item.id}
                data-tiktok-player-video
                src={videoSrc}
                controls
                autoPlay
                playsInline
                className="max-h-[60vh] w-full rounded-2xl bg-black object-contain"
              />
            ) : (
              <p className="p-6 text-center text-sm text-label-3">
                This video has not been downloaded yet. Press Refresh to save it.
              </p>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-label-3">Caption</h2>
            <p
              data-tiktok-player-caption
              className="whitespace-pre-wrap text-[15px] leading-relaxed text-white"
            >
              {item.caption || "(No caption)"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

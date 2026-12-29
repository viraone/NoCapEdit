"use client";
import { Film, Play } from "lucide-react";
import { formatPostedDate, formatViews } from "@/lib/tiktok/format";
import { tiktokCoverSrc, type TiktokVideoItem } from "@/lib/tiktok/videosBridge";

export function TiktokVideoTile({
  item,
  onSelect,
}: {
  item: TiktokVideoItem;
  onSelect: (item: TiktokVideoItem) => void;
}) {
  const coverSrc = item.hasCover ? tiktokCoverSrc(item.id) : null;
  const line = item.firstLine || "(No caption)";

  return (
    <button
      type="button"
      data-tiktok-tile={item.id}
      onClick={() => onSelect(item)}
      className="card group flex flex-col overflow-hidden rounded-2xl border border-sys-gray4 bg-sys-gray5 text-left transition hover:border-sys-gray2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sys-blue"
    >
      <div className="relative aspect-[9/16] w-full overflow-hidden bg-sys-gray6">
        {coverSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={coverSrc}
            alt={line}
            loading="lazy"
            className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-label-3">
            <Film size={28} />
            <span className="text-xs">No cover</span>
          </div>
        )}
        <span className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white opacity-90 transition group-hover:bg-sys-blue">
          <Play size={16} fill="currentColor" />
        </span>
        {item.removed && (
          <span
            data-tiktok-removed
            className="absolute left-2 top-2 rounded-full bg-amber-500/90 px-2.5 py-0.5 text-xs font-semibold text-black"
          >
            Not on TikTok now
          </span>
        )}
        {!item.saved && !item.removed && (
          <span className="absolute left-2 top-2 rounded-full bg-black/75 px-2.5 py-0.5 text-xs font-medium text-label-2">
            Not saved yet
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <div className="flex items-center justify-between gap-2 text-xs text-label-2">
          <span data-tiktok-views>{formatViews(item.viewCount)}</span>
          <span data-tiktok-date>{formatPostedDate(item.timestamp)}</span>
        </div>
        <p className="line-clamp-2 text-sm font-medium leading-snug text-white">{line}</p>
      </div>
    </button>
  );
}

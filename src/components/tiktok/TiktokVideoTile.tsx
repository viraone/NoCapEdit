"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Download, Film, Pencil, Play } from "lucide-react";
import { formatPostedDate, formatViews } from "@/lib/tiktok/format";
import { projectForTiktokVideo } from "@/lib/tiktok/editVideo";
import { tiktokCoverSrc, tiktokVideosBridge, type TiktokVideoItem } from "@/lib/tiktok/videosBridge";

export function TiktokVideoTile({
  item,
  onSelect,
}: {
  item: TiktokVideoItem;
  onSelect: (item: TiktokVideoItem) => void;
}) {
  const router = useRouter();
  const coverSrc = item.hasCover ? tiktokCoverSrc(item.id) : null;
  const line = item.firstLine || "(No caption)";
  const [status, setStatus] = useState<"idle" | "busy" | "done">("idle");
  const [editStatus, setEditStatus] = useState<"idle" | "busy">("idle");
  const [error, setError] = useState<string | null>(null);

  const bridge = tiktokVideosBridge();
  const canDownload = Boolean(bridge?.download) && (item.saved || !item.removed);

  const handleDownload = async () => {
    if (!bridge?.download) return;
    setStatus("busy");
    setError(null);
    try {
      const res = await bridge.download(item.id);
      if (res.ok) {
        setStatus("done");
      } else {
        setStatus("idle");
        setError(res.error ?? "Download failed.");
      }
    } catch {
      setStatus("idle");
      setError("Download failed.");
    }
  };

  const handleEdit = async () => {
    setEditStatus("busy");
    setError(null);
    try {
      const id = await projectForTiktokVideo(item);
      router.push(`/editor?id=${id}`);
    } catch (e) {
      setEditStatus("idle");
      setError(e instanceof Error ? e.message : "Could not open this video.");
    }
  };

  return (
    <div className="card group flex flex-col overflow-hidden rounded-2xl border border-sys-gray4 bg-sys-gray5 text-left transition hover:border-sys-gray2">
      <button
        type="button"
        data-tiktok-tile={item.id}
        onClick={() => onSelect(item)}
        className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sys-blue"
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

      {canDownload && (
        <div className="mx-3 mb-3 flex gap-2">
          <button
            type="button"
            data-tiktok-download={item.id}
            onClick={handleDownload}
            disabled={status === "busy"}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-sys-blue px-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap"
          >
            {status === "idle" && (
              <>
                <Download size={16} />
                <span>Download</span>
              </>
            )}
            {status === "busy" && <span>Downloading…</span>}
            {status === "done" && (
              <>
                <Check size={16} />
                <span>Downloaded</span>
              </>
            )}
          </button>
          <button
            type="button"
            data-tiktok-edit={item.id}
            onClick={handleEdit}
            disabled={editStatus === "busy"}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-white/10 px-2 text-sm font-semibold text-white transition hover:bg-white/20 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap"
          >
            {editStatus === "idle" && (
              <>
                <Pencil size={16} />
                <span>Edit</span>
              </>
            )}
            {editStatus === "busy" && <span>Opening…</span>}
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="mx-3 mb-3 text-xs text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

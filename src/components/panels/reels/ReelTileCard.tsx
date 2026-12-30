"use client";
import { useState } from "react";
import { AlertTriangle, Clapperboard, FolderOpen, RefreshCw, Share2, Trash2 } from "lucide-react";
import type { VideoProject } from "@/lib/models/project";
import { showClock, editedAgo, shortCount, type ReelTileData } from "@/lib/reels/tileData";
import { onWebsite } from "@/lib/chat/chatBridge";

interface ReelTileCardProps {
  reel: VideoProject;
  thumb?: string;
  current: boolean;
  busy: boolean;
  onCoach: (reel: VideoProject) => void;
  onEdit: (reel: VideoProject) => void;
  onExport: (reel: VideoProject) => void;
  onRecut: (reel: VideoProject) => void;
  onDelete: (reel: VideoProject) => Promise<void>;
  data: ReelTileData;
  poster?: string;
  now: number;
}

export function ReelTileCard({
  reel,
  thumb,
  current,
  busy,
  onCoach,
  onEdit,
  onExport,
  onRecut,
  onDelete,
  data,
  poster,
  now,
}: ReelTileCardProps) {
  const [confirm, setConfirm] = useState(false);
  const empty = data.empty;
  const title = data.title;
  const posterSrc = poster ?? thumb;
  const coachLabel = onWebsite() ? "Instagram coach" : "Bot Coach";

  const scoreColor =
    data.score !== null
      ? data.score >= 9
        ? "#c084fc"
        : data.score >= 8
          ? "#818cf8"
          : "#a1a1aa"
      : "#a1a1aa";

  return (
    <div
      data-reel={reel.id}
      data-current={current || undefined}
      className={`group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] transition-all duration-200 hover:-translate-y-0.5 hover:border-white/20 hover:shadow-xl hover:shadow-black/40 ${
        current ? "ring-2 ring-sys-blue" : ""
      }`}
    >
      <button
        type="button"
        data-reel-tile-open
        aria-label={`Open with ${coachLabel}: ${title}`}
        onClick={() => onCoach(reel)}
        disabled={empty}
        className="relative block w-full shrink-0 overflow-hidden bg-sys-gray6 aspect-[4/5]"
      >
        {posterSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={posterSrc}
            alt=""
            className="h-full w-full object-cover object-[center_30%] transition-transform duration-200 group-hover:scale-105"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-sys-gray3">
            {empty ? <AlertTriangle size={28} className="text-sys-orange" /> : <Clapperboard size={28} />}
          </span>
        )}

        {/* Top left: Reel index pill */}
        <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur">
          Reel {data.index}
        </span>

        {/* Editing badge */}
        {current && (
          <span className="absolute left-2 top-8 rounded-full bg-sys-blue px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
            Editing
          </span>
        )}

        {/* Score ring */}
        {data.score !== null && (
          <div
            className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full"
            style={{
              background: `conic-gradient(${scoreColor} ${(data.score / 10) * 360}deg, rgba(255,255,255,0.1) 0deg)`,
            }}
            title={`Score ${data.score} out of 10`}
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-black text-[11px] font-bold text-white">
              {data.score}
            </div>
          </div>
        )}

        {/* Bottom gradient with title and length */}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-3 pt-8">
          <div className="flex items-end justify-between gap-2">
            <p className="line-clamp-2 flex-1 min-w-0 text-left text-[14px] font-semibold text-white">{title}</p>
            {!empty && (
              <span className="shrink-0 text-[12px] font-semibold tabular-nums text-white/80">
                {showClock(data.length)}
              </span>
            )}
          </div>
        </div>
      </button>

      {empty ? (
        <div className="flex flex-1 items-center justify-center p-4 text-center text-[13px] text-white/60">
          empty: the cut didn&apos;t finish
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-2 p-3">
          {/* Opening line */}
          <p className="line-clamp-2 min-h-[2.5em] text-xs text-white/60">
            {data.openingLine ? `\u201C${data.openingLine}\u201D` : "No captions yet"}
          </p>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-2">
            <div className="flex flex-col items-center rounded-lg bg-white/5 py-2" title="Words per minute">
              <span className="text-[15px] font-semibold tabular-nums text-white">
                {data.wordsPerMinute !== null ? data.wordsPerMinute : "–"}
              </span>
              <span className="text-[10px] text-white/45">wpm</span>
            </div>
            <div className="flex flex-col items-center rounded-lg bg-white/5 py-2">
              <span className="text-[15px] font-semibold tabular-nums text-white">
                {data.firstWordAt !== null ? `${data.firstWordAt.toFixed(1)}s` : "–"}
              </span>
              <span className="text-[10px] text-white/45">first word</span>
            </div>
            <div className="flex flex-col items-center rounded-lg bg-white/5 py-2">
              <span className="text-[15px] font-semibold tabular-nums text-white">{data.cuts}</span>
              <span className="text-[10px] text-white/45">cuts</span>
            </div>
          </div>

          {/* Show range and edited ago */}
          <div className="flex items-center justify-between text-[11px] text-white/45">
            <span>
              {data.sourceStart !== null && data.sourceEnd !== null
                ? `Show ${showClock(data.sourceStart)} – ${showClock(data.sourceEnd)}`
                : ""}
            </span>
            <span>{editedAgo(data.editedAt, now)}</span>
          </div>

          {/* Chips */}
          <div className="flex flex-wrap gap-1.5">
            {data.hasCaptionText ? (
              <span className="rounded-full bg-green-500/15 px-2 py-0.5 text-[10px] font-medium text-green-400">
                Caption ready
              </span>
            ) : (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-400">
                No caption
              </span>
            )}
            {data.hashtagCount > 0 && (
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white/70">
                {data.hashtagCount === 1 ? "1 hashtag" : `${data.hashtagCount} hashtags`}
              </span>
            )}
            {data.results !== null && (
              <span className="rounded-full bg-purple-500/15 px-2 py-0.5 text-[10px] font-medium text-purple-400">
                {data.results.views !== null || data.results.likes !== null ? (
                  <>
                    {data.results.views !== null ? `${shortCount(data.results.views)} views` : ""}
                    {data.results.views !== null && data.results.likes !== null ? " · " : ""}
                    {data.results.likes !== null ? `${shortCount(data.results.likes)} likes` : ""}
                  </>
                ) : (
                  "Results saved"
                )}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Action bar */}
      <div className="mt-auto flex items-center gap-2 border-t border-white/10 px-2.5 py-2">
        <button
          type="button"
          data-reel-tile-edit
          title="Open this reel in the editor"
          onClick={() => onEdit(reel)}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[13px] font-medium text-black transition-colors hover:bg-white/90"
        >
          <FolderOpen size={15} /> Open
        </button>
        {empty ? (
          <button
            type="button"
            data-recut
            disabled={busy}
            onClick={() => onRecut(reel)}
            className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[13px] text-white/70 hover:bg-white/10 disabled:opacity-50"
          >
            <RefreshCw size={15} /> Cut again
          </button>
        ) : (
          <button
            type="button"
            data-reel-tile-share
            aria-label="Share"
            title="Share"
            onClick={() => onExport(reel)}
            className="flex items-center justify-center rounded-lg p-2 text-white/70 hover:bg-white/10"
          >
            <Share2 size={15} />
          </button>
        )}
        {!current && (
          <button
            type="button"
            data-reel-tile-delete
            aria-label="Delete"
            title="Delete"
            onClick={() => {
              if (confirm) {
                setConfirm(false);
                void onDelete(reel);
              } else {
                setConfirm(true);
              }
            }}
            onMouseLeave={() => setConfirm(false)}
            onBlur={() => setConfirm(false)}
            className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[13px] text-sys-red hover:bg-white/10"
          >
            <Trash2 size={15} /> {confirm ? "Press again" : ""}
          </button>
        )}
      </div>
    </div>
  );
}

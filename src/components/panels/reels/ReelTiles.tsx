"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type { VideoProject } from "@/lib/models/project";
import { useReelTiles } from "@/lib/reels/tilesStore";
import { ReelTileCard } from "./ReelTileCard";
import { ReelTilesToolbar } from "./ReelTilesToolbar";
import { useReelPosters } from "./useReelPosters";
import { reelTileData, reelsSummary, sortTiles } from "@/lib/reels/tileData";
import { loadPosts } from "@/lib/coach/postResults";

export interface ReelTilesProps {
  reels: VideoProject[];
  project: VideoProject;
  thumbs: Record<string, string>;
  isReel: boolean;
  sourceName: string | null;
  note: string | null;
  busy: boolean;
  onCoach: (reel: VideoProject) => void;
  onEdit: (reel: VideoProject) => void;
  onExport: (reel: VideoProject) => void;
  onRecut: (reel: VideoProject) => void;
  onDelete: (reel: VideoProject) => Promise<void>;
  onSource: () => void;
  onSettings: () => void;
  onClose: () => void;
  banner?: ReactNode;
}

export function ReelTiles({
  reels,
  project,
  thumbs,
  isReel,
  sourceName,
  note,
  busy,
  onCoach,
  onEdit,
  onExport,
  onRecut,
  onDelete,
  onSource,
  onSettings,
  onClose,
  banner,
}: ReelTilesProps) {
  const slot = useReelTiles((s) => s.slot);
  const setShown = useReelTiles((s) => s.setShown);

  useEffect(() => {
    setShown(true);
    return () => setShown(false);
  }, [setShown]);

  const live = useMemo(() => reels.map((r) => (r.id === project.id ? project : r)), [reels, project]);
  const posters = useReelPosters(live);
  const items = useMemo(() => {
    const posts = loadPosts();
    return live.map((r) => reelTileData(r, posts));
  }, [live]);
  const [now] = useState(() => Date.now());
  const sort = useReelTiles((s) => s.sort);
  const onlyWithoutResults = useReelTiles((s) => s.onlyWithoutResults);
  const setSort = useReelTiles((s) => s.setSort);
  const setOnlyWithoutResults = useReelTiles((s) => s.setOnlyWithoutResults);

  if (!slot) return null;

  return createPortal(
    <div data-reel-tiles className="card flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-sys-gray5">
      <div className="flex items-center gap-2 border-b border-sys-gray4 p-3">
        <h2 className="text-[17px] font-semibold">All reels ({reels.length})</h2>
        {isReel && (
          <button
            type="button"
            data-reel-tiles-source
            onClick={onSource}
            className="text-[13px] text-sys-blue underline-offset-2 hover:underline"
          >
            ← {sourceName ?? "Source video"}
          </button>
        )}
        {note && <span className="text-[11px] text-sys-green">{note}</span>}
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            data-reel-tiles-settings
            onClick={onSettings}
            className="rounded px-3 py-1.5 text-[13px] hover:bg-sys-gray6"
          >
            Reel settings
          </button>
          <button
            type="button"
            data-reel-tiles-close
            aria-label="Close reels"
            onClick={onClose}
            className="rounded p-1.5 hover:bg-sys-gray6"
          >
            <X size={18} />
          </button>
        </div>
      </div>
      <ReelTilesToolbar
        summary={reelsSummary(items)}
        sort={sort}
        onSort={setSort}
        onlyWithoutResults={onlyWithoutResults}
        onOnlyWithoutResults={setOnlyWithoutResults}
      />
      {banner && (
        <div className="px-4 pt-4 max-w-md">
          {banner}
        </div>
      )}
      <div
        data-reel-tile-grid
        className="grid auto-rows-max content-start gap-3 overflow-y-auto p-4 grid-cols-[repeat(auto-fill,minmax(220px,1fr))]"
      >
        {sortTiles(items, sort, onlyWithoutResults).map((data) => {
          const reel = live.find((r) => r.id === data.id)!;
          return (
            <ReelTileCard
              key={data.id}
              data={data}
              poster={posters[data.id]}
              now={now}
              reel={reel}
              thumb={thumbs[reel.id]}
              current={isReel && reel.id === project.id}
              busy={busy}
              onCoach={onCoach}
              onEdit={onEdit}
              onExport={onExport}
              onRecut={onRecut}
              onDelete={onDelete}
            />
          );
        })}
        {items.length > 0 && sortTiles(items, sort, onlyWithoutResults).length === 0 && (
          <div className="col-span-full flex items-center justify-center py-8 text-[13px] text-white/55">
            Every reel has results saved.
          </div>
        )}
      </div>
    </div>,
    slot,
  );
}

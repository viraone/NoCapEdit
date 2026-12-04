"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Clapperboard, FolderOpen, RefreshCw, Share2, Trash2, X } from "lucide-react";
import { isEmptyReel } from "@/lib/edit/reelMaker";
import { projectDuration } from "@/lib/models/timeline";
import type { VideoProject } from "@/lib/models/project";
import { formatTime } from "@/lib/utils/time";
import { useReelTiles } from "@/lib/reels/tilesStore";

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
}

interface TileProps {
  reel: VideoProject;
  project: VideoProject;
  thumb?: string;
  current: boolean;
  busy: boolean;
  onCoach: (reel: VideoProject) => void;
  onEdit: (reel: VideoProject) => void;
  onExport: (reel: VideoProject) => void;
  onRecut: (reel: VideoProject) => void;
  onDelete: (reel: VideoProject) => Promise<void>;
}

function ReelTile({ reel, project, thumb, current, busy, onCoach, onEdit, onExport, onRecut, onDelete }: TileProps) {
  const [confirm, setConfirm] = useState(false);
  const empty = isEmptyReel(reel);
  const shown = current ? project : reel;
  const title = reel.reel?.title ?? "";

  return (
    <div
      data-reel={reel.id}
      data-current={current || undefined}
      className={`flex flex-col overflow-hidden rounded-2xl border bg-sys-gray5 ${current ? "border-sys-blue" : "border-sys-gray4"}`}
    >
      <button
        type="button"
        data-reel-tile-open
        aria-label={`Open with the AI coach: ${title}`}
        onClick={() => onCoach(reel)}
        disabled={empty}
        className="relative block w-full overflow-hidden bg-sys-gray6"
        style={{ aspectRatio: "16 / 10" }}
      >
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumb} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-sys-gray3">
            {empty ? <AlertTriangle size={28} className="text-sys-orange" /> : <Clapperboard size={28} />}
          </span>
        )}
        <span className="absolute left-1.5 top-1.5 rounded-md bg-[#b95ad8] px-2 py-1 text-[12px] font-bold text-white">
          Reel {reel.reel?.index} · {reel.reel?.score}/10
        </span>
        {!empty && (
          <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/70 px-2 py-1 text-[13px] font-semibold tabular-nums text-white">
            {formatTime(projectDuration(shown.clips))}
          </span>
        )}
        {current && (
          <span className="absolute right-1.5 top-1.5 rounded-md bg-sys-blue px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-white">
            Editing
          </span>
        )}
      </button>
      <div className="min-w-0 flex-1 px-4 pt-3">
        <p className="line-clamp-2 text-[16px] font-semibold">{title}</p>
        <p className="mt-1 text-[13px] text-label-2">
          {empty ? "empty: the cut didn't finish" : `from ${formatTime(shown.reel?.start ?? 0)}`}
        </p>
      </div>
      <div className="mt-3 flex items-center gap-2 border-t border-sys-gray4 px-2.5 py-2">
        <button
          type="button"
          data-reel-tile-edit
          title="Open this reel in the editor"
          onClick={() => onEdit(reel)}
          className="flex items-center gap-1 rounded px-2 py-1.5 text-[13px] hover:bg-sys-gray6"
        >
          <FolderOpen size={15} /> Open
        </button>
        {empty ? (
          <button
            type="button"
            data-recut
            disabled={busy}
            onClick={() => onRecut(reel)}
            className="flex items-center gap-1 rounded px-2 py-1.5 text-[13px] hover:bg-sys-gray6 disabled:opacity-50"
          >
            <RefreshCw size={15} /> Cut again
          </button>
        ) : (
          <button
            type="button"
            data-reel-tile-share
            title="Export this reel"
            onClick={() => onExport(reel)}
            className="flex items-center gap-1 rounded px-2 py-1.5 text-[13px] hover:bg-sys-gray6"
          >
            <Share2 size={15} /> Share
          </button>
        )}
        {!current && (
          <button
            type="button"
            data-reel-tile-delete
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
            className="ml-auto flex items-center gap-1 rounded px-2 py-1.5 text-[13px] text-sys-red hover:bg-sys-gray6"
          >
            <Trash2 size={15} /> {confirm ? "Press again to delete" : "Delete"}
          </button>
        )}
      </div>
    </div>
  );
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
}: ReelTilesProps) {
  const slot = useReelTiles((s) => s.slot);
  const setShown = useReelTiles((s) => s.setShown);

  useEffect(() => {
    setShown(true);
    return () => setShown(false);
  }, [setShown]);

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
      <div
        data-reel-tile-grid
        className="grid content-start gap-5 overflow-y-auto p-5 grid-cols-[repeat(auto-fill,minmax(320px,1fr))]"
      >
        {reels.map((reel) => (
          <ReelTile
            key={reel.id}
            reel={reel}
            project={project}
            thumb={thumbs[reel.id]}
            current={isReel && reel.id === project.id}
            busy={busy}
            onCoach={onCoach}
            onEdit={onEdit}
            onExport={onExport}
            onRecut={onRecut}
            onDelete={onDelete}
          />
        ))}
      </div>
    </div>,
    slot,
  );
}

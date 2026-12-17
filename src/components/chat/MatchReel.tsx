"use client";
import { useState } from "react";
import { useEditor } from "@/store/editorStore";
import { listProjects } from "@/lib/storage/db";
import { matchReel } from "@/lib/coach/matchReel";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import type { VideoProject } from "@/lib/models/project";

export function MatchReel() {
  const project = useEditor((s) => s.project);
  const [open, setOpen] = useState(false);
  const [projects, setProjects] = useState<VideoProject[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<{ projectId: string; text: string; source?: VideoProject } | null>(null);

  if (!project) return null;

  const currentProjectId = project.id;
  const visibleNote = (() => {
    if (!note || note.projectId !== currentProjectId) return null;
    if (note.source) {
      const clone = structuredClone(project);
      if (matchReel(clone, note.source).length !== 0) return null;
    }
    return note.text;
  })();

  const toggleList = async () => {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    setError(null);
    setLoading(true);
    try {
      const all = await listProjects();
      const others = all.filter((p) => p.id !== currentProjectId);
      setProjects(others);
    } catch {
      setError("Could not read your saved reels.");
      setProjects(null);
    } finally {
      setLoading(false);
    }
  };

  const pick = (source: VideoProject) => {
    if (activeMoment() !== null) {
      setNote({ projectId: currentProjectId, text: "Close the open moment first." });
      return;
    }

    const current = useEditor.getState().project;
    if (!current) return;

    const copy = structuredClone(current);
    const changed = matchReel(copy, source);

    if (changed.length === 0) {
      setNote({ projectId: currentProjectId, text: `Already matches ${source.name}. Nothing changed.`, source });
    } else {
      useEditor.getState().update((draft) => {
        matchReel(draft, source);
      });
      setNote({
        projectId: currentProjectId,
        text: `Copied from ${source.name}: ${changed.join(", ")}. Undo is at the top of the window.`,
        source,
      });
    }
    setOpen(false);
  };

  const formatDate = (ts: number) => {
    return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  };

  return (
    <div className="mt-3 rounded-xl border border-sys-gray4 bg-sys-gray5 p-4" data-match-reel>
      <p className="text-[16px] font-medium text-white">Match another reel</p>
      <p className="mt-1 text-[14px] text-label-3">
        Copy the caption style, title fonts and music level from a reel you saved.
      </p>

      <div className="mt-2">
        <button
          type="button"
          data-match-open
          onMouseDown={(e) => e.preventDefault()}
          onClick={toggleList}
          className="w-full rounded-lg bg-sys-blue px-4 py-3 text-[14px] font-medium text-white hover:bg-sys-blue/90"
        >
          Choose a reel
        </button>
      </div>

      {open && (
        <div className="mt-3 max-h-[240px] overflow-y-auto space-y-1 border-t border-sys-gray4 pt-3">
          {loading && <p className="text-[13px] text-label-3">Loading...</p>}
          {error && <p className="text-[13px] text-sys-red">{error}</p>}
          {!loading && !error && projects && projects.length === 0 && (
            <p className="text-[13px] text-label-3">No other saved reels yet.</p>
          )}
          {!loading && !error && projects && projects.map((p) => (
            <button
              key={p.id}
              type="button"
              data-match-pick
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(p)}
              className="block w-full text-left rounded-lg px-3 py-2.5 text-[14px] text-white hover:bg-sys-gray4"
            >
              <span className="font-medium">{p.name}</span>
              <span className="ml-2 text-[13px] text-label-3">{formatDate(p.updatedAt)}</span>
            </button>
          ))}
        </div>
      )}

      {visibleNote && (
        <p data-match-note className="mt-2 text-[13px] text-label-3">
          {visibleNote}
        </p>
      )}
    </div>
  );
}

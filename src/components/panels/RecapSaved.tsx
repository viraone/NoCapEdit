"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Scissors, Captions, Type, Music, Upload, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { engine } from "@/lib/playback/engine";
import { listProjects } from "@/lib/storage/db";
import { useEditor } from "@/store/editorStore";
import { loadTrailers, recordedSource, trailerSource, trailersOf, type NamedProject, type TrailerEntry } from "@/lib/recap/recapSession";

const EDITS = [
  { tool: "clips", icon: Scissors, title: "Cut, move or delete clips", help: "Or drag them on the timeline below." },
  { tool: "subtitles", icon: Captions, title: "Fix the captions", help: "Correct any wrong words." },
  { tool: "text", icon: Type, title: "Change the words on screen", help: "Opening line, names and end card." },
  { tool: "music", icon: Music, title: "Change the music", help: "Volume, or a different song." },
] as const;

export function useRecapHome(
  projectId: string | null,
  projectName: string,
  trailerId: string | null,
): { show: NamedProject | null; trailers: TrailerEntry[] } {
  const [state, setState] = useState<{
    forId: string | null;
    show: NamedProject | null;
    trailers: TrailerEntry[];
  }>({ forId: null, show: null, trailers: [] });

  useEffect(() => {
    if (projectId === null) return;
    let alive = true;
    listProjects()
      .then((all) => {
        if (!alive) return;
        const self: NamedProject = { id: projectId, name: projectName };
        const show = trailerSource(self, all, recordedSource(projectId));
        const createdAtById = new Map(all.map((p) => [p.id, p.createdAt]));
        const trailers = trailersOf(self, all, loadTrailers(projectId)).map((t) =>
          t.madeAt === null ? { ...t, madeAt: createdAtById.get(t.id) ?? null } : t,
        );
        setState({ forId: projectId, show, trailers });
      })
      .catch(() => {
        // ignore
      });
    return () => {
      alive = false;
    };
  }, [projectId, projectName, trailerId]);

  if (state.forId !== projectId) {
    return { show: null, trailers: [] };
  }
  return { show: state.show, trailers: state.trailers };
}

export function TrailerHome({ show, name }: { show: NamedProject; name: string }) {
  const router = useRouter();
  const setTool = useEditor((s) => s.setTool);
  return (
    <div data-recap-trailer-home className="space-y-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-3">
      <p className="text-[18px] font-bold text-white">Edit this trailer</p>
      <p className="text-[14px] text-label-2">“{name}” is saved. Your changes save as you make them.</p>
      {EDITS.map(({ tool, icon: Icon, title, help }) => (
        <button
          key={tool}
          type="button"
          data-recap-edit-tool={tool}
          onClick={() => { engine.pause(); setTool(tool); }}
          className="flex w-full items-center gap-3 rounded-[10px] border border-white/50 bg-[#4a4a52] px-3 py-2 text-left text-white"
        >
          <Icon size={20} className="shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">{title}</span>
            <span className="block text-[13px] text-white/70">{help}</span>
          </span>
        </button>
      ))}
      <Button
        variant="primary"
        size="lg"
        className="w-full"
        data-recap-edit-tool="export"
        onClick={() => { engine.pause(); setTool("export"); }}
      >
        <Upload size={16} /> Export the video
      </Button>
      <p className="text-[14px] text-label-2">Come back here with the sparkle icon on the left.</p>
      <div className="border-t border-sys-gray4 pt-2 space-y-1">
        <Button
          variant="outline"
          size="bar"
          className="w-full"
          data-recap-back
          onClick={() => {
            engine.pause();
            router.push(`/editor?id=${show.id}&tool=recap`);
          }}
        >
          <ArrowLeft size={16} /> Back to the show
        </Button>
        <p className="text-[13px] text-label-2">To change comics, order or photos in “{show.name}”. Making again gives a new trailer, without edits made here.</p>
      </div>
    </div>
  );
}

export function SavedTrailers({ trailers }: { trailers: TrailerEntry[] }) {
  const router = useRouter();
  if (trailers.length === 0) return null;
  return (
    <div data-recap-saved className="space-y-2">
      <p className="text-[15px] font-semibold text-white">Saved trailers ({trailers.length})</p>
      {trailers.map((t) => (
        <div
          key={t.id}
          className="flex items-center gap-2 rounded-lg border border-sys-gray4 bg-sys-gray5 px-3 py-2"
        >
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] text-white">{t.name}</p>
            {t.madeAt !== null && (
              <p className="text-[14px] text-label-2">
                {new Date(t.madeAt).toLocaleString(undefined, {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </p>
            )}
          </div>
          <Button
            variant="outline"
            size="bar"
            data-recap-saved-open
            onClick={() => {
              engine.pause();
              router.push(`/editor?id=${t.id}&tool=recap`);
            }}
          >
            Open
          </Button>
        </div>
      ))}
    </div>
  );
}

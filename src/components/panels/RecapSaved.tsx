"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { engine } from "@/lib/playback/engine";
import { listProjects } from "@/lib/storage/db";
import { loadTrailers, recordedSource, trailerSource, trailersOf, type NamedProject, type TrailerEntry } from "@/lib/recap/recapSession";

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
  return (
    <div data-recap-trailer-home className="space-y-2 rounded-lg border border-sys-gray4 bg-sys-gray5 p-3">
      <div className="flex items-center gap-2 text-[17px] font-bold text-white">
        <Check size={16} />
        This trailer is saved
      </div>
      <p className="text-[15px] text-label-2">
        It is in Projects as “{name}”. Your laughs and picks are kept with the show it came from.
      </p>
      <Button
        variant="primary"
        size="lg"
        className="w-full"
        data-recap-back
        onClick={() => {
          engine.pause();
          router.push(`/editor?id=${show.id}&tool=recap`);
        }}
      >
        Back to the show
      </Button>
      <p className="text-[14px] text-label-2">Show: {show.name}</p>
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

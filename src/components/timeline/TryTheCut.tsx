"use client";

import { useEffect, useState } from "react";
import { useTryCut } from "@/lib/edit/tryCutStore";
import { joinFor, cutVersions } from "@/lib/edit/cutVersions";
import { useEditor } from "@/store/editorStore";
import { engine } from "@/lib/playback/engine";
import { playRange } from "@/lib/edit/playRange";
import { rippleTimeline } from "@/lib/models/ripple";
import { layoutClips } from "@/lib/models/timeline";
import { runCleanJob } from "@/lib/audio/cleanJob";

export function TryTheCut() {
  const { clipId, returnTo, close } = useTryCut();
  const project = useEditor((s) => s.project);
  const assetUrls = useEditor((s) => s.assetUrls);

  const [pick, setPick] = useState({ clipId: "", id: "now" });
  const picked = pick.clipId === clipId ? pick.id : "now";

  useEffect(() => () => useTryCut.getState().close(), []);

  useEffect(() => {
    if (!project || !clipId) {
      return;
    }

    const join = joinFor(project, clipId);
    if (!join) {
      return;
    }

    const versions = cutVersions(project, join);
    const version = versions.find((v) => v.id === picked);
    if (!version) {
      return;
    }

    let draft = project;
    if (picked !== "now") {
      draft = structuredClone(project);
      version.apply(draft);
      rippleTimeline(project, draft);
    }

    engine.pause();
    engine.setProject(draft, assetUrls);

    const layouts = layoutClips(draft.clips);
    const rightLayout = layouts.find((l) => l.clip.id === join.rightId);
    if (!rightLayout) {
      return;
    }

    const t = rightLayout.start;
    const cancel = playRange(Math.max(0, t - 1.5), t + 1.5, true);

    return () => {
      cancel();
      engine.pause();
      const s = useEditor.getState();
      if (s.project) {
        engine.setProject(s.project, s.assetUrls);
      }
    };
  }, [project, clipId, picked, assetUrls]);

  useEffect(() => {
    if (!clipId) {
      return;
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        setTimeout(() => {
          useEditor.getState().seek(returnTo);
        }, 0);
      }
    };

    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [clipId, close, returnTo]);

  if (!clipId || !project) {
    return null;
  }

  const join = joinFor(project, clipId);
  if (!join) {
    return null;
  }

  const versions = cutVersions(project, join);
  const version = versions.find((v) => v.id === picked);
  const canKeep = picked !== "now" && !!version;

  const handleClose = () => {
    close();
    setTimeout(() => {
      useEditor.getState().seek(returnTo);
    }, 0);
  };

  const handleKeep = () => {
    if (!version) {
      return;
    }
    const apply = version.apply;
    close();
    setTimeout(() => {
      useEditor.getState().update((p) => apply(p), { history: true, ripple: true });
      useEditor.getState().seek(returnTo);
    }, 0);
  };

  const handleClean = () => {
    void runCleanJob(project, [join.leftId, join.rightId]);
  };

  return (
    <div
      data-try-cut
      role="dialog"
      aria-label="Try the cut"
      className="fixed right-4 top-20 z-40 w-[300px] max-h-[calc(100vh-6rem)] overflow-y-auto rounded-lg border border-white/20 bg-black/90 p-3 text-[13px] text-white shadow-xl"
    >
      <h2 className="mb-2 text-sm font-semibold">Try the cut</h2>
      <p className="mb-3 text-[12px] text-white/60">
        The join is playing on a loop. Watch, listen, then keep one.
      </p>
      <div className="mb-3 flex flex-col gap-2">
        {versions.map((v) => {
          const isPicked = v.id === picked;
          return (
            <button
              key={v.id}
              role="radio"
              aria-checked={isPicked}
              onClick={() => setPick({ clipId, id: v.id })}
              className={
                "rounded-md border p-2 text-left transition-colors " +
                (isPicked
                  ? "border-blue-500 bg-white/10"
                  : "border-white/20 hover:bg-white/5")
              }
            >
              <div className="font-medium">{v.label}</div>
              <div className="text-[11px] text-white/50">{v.hint}</div>
            </button>
          );
        })}
      </div>
      <button
        onClick={handleClean}
        className="mb-3 w-full rounded-md border border-white/20 p-2 text-left hover:bg-white/5"
      >
        Clean up the sound on both sides
      </button>
      <div className="flex gap-2">
        <button
          onClick={handleKeep}
          disabled={!canKeep}
          className="flex-1 rounded-md bg-blue-600 p-2 font-medium disabled:opacity-40"
        >
          Keep this one
        </button>
        <button
          onClick={handleClose}
          className="flex-1 rounded-md border border-white/20 p-2 hover:bg-white/5"
        >
          Close
        </button>
      </div>
    </div>
  );
}

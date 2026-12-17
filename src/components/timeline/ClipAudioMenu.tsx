"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Wand2, Undo2 } from "lucide-react";
import type { Clip } from "@/lib/models/project";
import { clipPair } from "@/lib/audio/clipPair";
import { planCleanup, cleanClipsAudio, restoreOriginalAudio } from "@/lib/audio/cleanClips";
import { useEditor } from "@/store/editorStore";

interface MenuState {
  x: number;
  y: number;
  clipId: string;
  nearStart: boolean;
}

interface JobState {
  message: string;
  progress: number | null;
  clipCount: number;
}

export function useClipAudioMenu(project: { id: string; clips: Clip[] }): {
  open: (e: React.MouseEvent<HTMLElement>, clipId: string) => void;
  element: React.ReactNode;
} {
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [job, setJob] = useState<JobState | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const close = useCallback(() => setMenu(null), []);

  const open = useCallback(
    (e: React.MouseEvent<HTMLElement>, clipId: string) => {
      if (abortRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      useEditor.getState().select({ kind: "clip", id: clipId });
      const nearStart = e.clientX - e.currentTarget.getBoundingClientRect().left < 14;
      setMenu({ x: e.clientX, y: e.clientY, clipId, nearStart });
    },
    [],
  );

  const runJob = async (ids: string[]) => {
    const count = planCleanup(project.clips, ids).groups.reduce((n, g) => n + g.clipIds.length, 0);
    const controller = new AbortController();
    abortRef.current = controller;
    setJob({ message: "Starting", progress: null, clipCount: count });
    try {
      const r = await cleanClipsAudio(project, ids, {
        signal: controller.signal,
        onProgress: (message, progress) => setJob({ message, progress, clipCount: count }),
      });
      useEditor.getState().setNotice(
        r.cleaned === 0
          ? "Nothing to clean up here."
          : r.cleaned === 1
            ? "Cleaned up the clip audio."
            : `Cleaned up the audio of ${r.cleaned} clips.`,
      );
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        useEditor.getState().setNotice(
          `Could not clean up the audio: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    } finally {
      abortRef.current = null;
      setJob(null);
    }
  };

  // Close menu on Escape, pointerdown outside, window blur, resize, wheel/scroll
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      close();
    };
    const onBlur = () => close();
    const onResize = () => close();
    const onWheel = () => close();
    const onScroll = () => close();
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("blur", onBlur);
    window.addEventListener("resize", onResize);
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("scroll", onScroll);
    };
  }, [menu, close]);

  // Abort running job on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const element =
    typeof document === "undefined"
      ? null
      : createPortal(
          <>
            {menu && (() => {
              const pair = clipPair(project.clips, menu.clipId, menu.nearStart);
              const plan = planCleanup(project.clips, pair.ids);
              const singlePlan = planCleanup(project.clips, [menu.clipId]);
              const hasAudioAsset = pair.ids.some((id) => {
                const c = project.clips.find((cl) => cl.id === id);
                return c?.audioAssetId;
              });

              return (
                <div
                  ref={menuRef}
                  role="menu"
                  className="fixed z-50 rounded-lg border border-white/20 bg-black/90 py-1 text-[13px] text-white shadow-xl min-w-[260px]"
                  style={{ left: Math.max(4, Math.min(menu.x, window.innerWidth - 280)), top: Math.max(4, Math.min(menu.y, window.innerHeight - 170)) }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onContextMenu={(e) => e.preventDefault()}
                >
                  <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white/50">
                    Audio
                  </div>
                  {pair.other !== null && (
                    <button
                      type="button"
                      role="menuitem"
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent"
                      disabled={plan.groups.length === 0}
                      title={plan.groups.length === 0 ? "Already cleaned" : undefined}
                      onClick={() => {
                        close();
                        void runJob(pair.ids);
                      }}
                    >
                      <Wand2 size={14} />
                      {pair.other === "next"
                        ? "Clean up this clip and the next one"
                        : "Clean up this clip and the one before"}
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent"
                    disabled={singlePlan.groups.length === 0}
                    title={singlePlan.groups.length === 0 ? "Already cleaned" : undefined}
                    onClick={() => {
                      close();
                      void runJob([menu.clipId]);
                    }}
                  >
                    <Wand2 size={14} />
                    Clean up this clip only
                  </button>
                  {hasAudioAsset && (
                    <button
                      type="button"
                      role="menuitem"
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent"
                      onClick={() => {
                        close();
                        const n = restoreOriginalAudio(pair.ids);
                        useEditor.getState().setNotice(
                          n === 1 ? "Back to the original sound." : `Back to the original sound on ${n} clips.`,
                        );
                      }}
                    >
                      <Undo2 size={14} />
                      {pair.ids.length > 1 ? "Use original sound for both clips" : "Use original sound"}
                    </button>
                  )}
                </div>
              );
            })()}
            {job && (
              <div
                role="status"
                className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 flex items-center gap-3 rounded-full border border-white/30 bg-black/90 px-4 py-2 text-[13px] font-semibold text-white shadow-xl"
              >
                <span>
                  Cleaning the sound of {job.clipCount} {job.clipCount === 1 ? "clip" : "clips"}… {job.message}
                  {typeof job.progress === "number" ? ` ${Math.round(job.progress * 100)}%` : ""}
                </span>
                <button
                  type="button"
                  className="rounded-full bg-white/15 px-3 py-0.5 hover:bg-white/25"
                  onClick={() => abortRef.current?.abort()}
                >
                  Cancel
                </button>
              </div>
            )}
          </>,
          document.body,
        );

  return { open, element };
}

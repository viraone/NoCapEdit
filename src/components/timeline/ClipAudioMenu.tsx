"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Wand2, Undo2 } from "lucide-react";
import type { VideoProject } from "@/lib/models/project";
import { ClipInfoSection } from "./ClipInfoPanel";
import { TrimSubmenu } from "./TrimSubmenu";
import { RunMenuItems } from "./RunMenuItems";
import { clipPair } from "@/lib/audio/clipPair";
import { planCleanup, restoreOriginalAudio } from "@/lib/audio/cleanClips";
import { useEditor } from "@/store/editorStore";
import { cancelCleanJob, runCleanJob, useCleanJob } from "@/lib/audio/cleanJob";

interface MenuState {
  x: number;
  y: number;
  clipId: string;
  nearStart: boolean;
  runMode: boolean;
}

export function useClipAudioMenu(project: VideoProject): {
  open: (e: React.MouseEvent<HTMLElement>, clipId: string) => void;
  element: React.ReactNode;
} {
  const [menu, setMenu] = useState<MenuState | null>(null);
  const job = useCleanJob();
  const menuRef = useRef<HTMLDivElement | null>(null);

  const close = useCallback(() => setMenu(null), []);

  const open = useCallback(
    (e: React.MouseEvent<HTMLElement>, clipId: string) => {
      if (job) return;
      e.preventDefault();
      e.stopPropagation();
      const clipRun = useEditor.getState().clipRun;
      const runMode =
        clipRun.includes(clipId) &&
        clipRun.filter((id) => project.clips.some((c) => c.id === id)).length >= 2;
      if (!runMode) {
        useEditor.getState().select({ kind: "clip", id: clipId });
      }
      const nearStart = e.clientX - e.currentTarget.getBoundingClientRect().left < 14;
      setMenu({ x: e.clientX, y: e.clientY, clipId, nearStart, runMode });
    },
    [job, project],
  );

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
    const onWheel = (e: WheelEvent) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      close();
    };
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

  const element =
    typeof document === "undefined"
      ? null
      : createPortal(
          <>
            {menu && (() => {
              if (menu.runMode) {
                const menuLeft = Math.max(4, Math.min(menu.x, window.innerWidth - 270));
                const menuTop = Math.max(4, Math.min(menu.y, window.innerHeight - 205));
                return (
                  <div
                    ref={menuRef}
                    role="menu"
                    className="fixed z-50 rounded-lg border border-white/20 bg-black/90 py-1 text-[13px] text-white shadow-xl w-[260px] flex flex-col"
                    style={{ left: menuLeft, top: menuTop, maxHeight: window.innerHeight - menuTop - 8 }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onContextMenu={(e) => e.preventDefault()}
                  >
                    <RunMenuItems run={useEditor.getState().clipRun} onDone={close} />
                  </div>
                );
              }
              const pair = clipPair(project.clips, menu.clipId, menu.nearStart);
              const plan = planCleanup(project.clips, pair.ids);
              const singlePlan = planCleanup(project.clips, [menu.clipId]);
              const hasAudioAsset = pair.ids.some((id) => {
                const c = project.clips.find((cl) => cl.id === id);
                return c?.audioAssetId;
              });

              const menuLeft = Math.max(4, Math.min(menu.x, window.innerWidth - 400));
              const menuWidth = 380;
              const menuTop = Math.max(4, Math.min(menu.y, window.innerHeight - 640));
              const openLeft = window.innerWidth - menuLeft - menuWidth < 260;

              return (
                <div
                  ref={menuRef}
                  role="menu"
                  className="fixed z-50 rounded-lg border border-white/20 bg-black/90 py-1 text-[13px] text-white shadow-xl w-[380px] flex flex-col"
                  style={{ left: menuLeft, top: menuTop, maxHeight: window.innerHeight - menuTop - 8 }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onContextMenu={(e) => e.preventDefault()}
                >
                  {/* First, and outside the scrolling part, or its fly-out would be cut off. */}
                  <div className="border-b border-white/10 mb-1 pb-1">
                    <TrimSubmenu clipId={menu.clipId} openLeft={openLeft} onClose={close} />
                  </div>
                  <div className="min-h-0 overflow-y-auto">
                    <ClipInfoSection project={project} clipId={menu.clipId} onDone={close} />
                    <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white/50 border-t border-white/10 mt-1">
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
                          void runCleanJob(project, pair.ids);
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
                        void runCleanJob(project, [menu.clipId]);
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
                  onClick={() => cancelCleanJob()}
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

"use client";
import { useState } from "react";
import { ChevronRight, Scissors, Check } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import { useTryCut } from "@/lib/edit/tryCutStore";
import { useSafeTrim } from "@/lib/edit/safeTrimStore";
import { useDropOff } from "@/lib/edit/dropOffStore";
import { pieceAfter, fadeIntoUpper } from "@/lib/edit/upperEdit";
import type { TransitionType } from "@/lib/models/project";

interface TrimSubmenuProps {
  clipId: string;
  openLeft: boolean;
  onClose: () => void;
}

export function TrimSubmenu({ clipId, openLeft, onClose }: TrimSubmenuProps) {
  const [showFlyout, setShowFlyout] = useState(false);
  const safe = useSafeTrim((s) => s.on);
  const project = useEditor((s) => s.project);
  const clip = project?.clips.find((c) => c.id === clipId);
  const currentIndex = project?.clips.findIndex((c) => c.id === clipId) ?? -1;
  const isLast = project ? currentIndex === project.clips.length - 1 : true;
  const currentType = clip?.transition.type;
  const next = project ? pieceAfter(project, clipId) : null;

  const handleSelect = (type: TransitionType) => {
    onClose();
    if (next && (type === "fade" || type === "fadeblack")) {
      useEditor.getState().update((p) => void fadeIntoUpper(p, clipId, type), { history: true, ripple: true });
      useEditor.getState().setNotice(`"${next.clip.name}" moved to the bottom track so it can blend in. Undo puts it back.`);
      return;
    }
    if (currentType !== type) {
      useEditor.getState().update((p) => {
        const c = p.clips.find((c) => c.id === clipId);
        if (c) c.transition.type = type;
      }, { history: true, ripple: true });
    }
  };

  return (
    <div
      className="relative"
      onMouseEnter={() => setShowFlyout(true)}
      onMouseLeave={() => setShowFlyout(false)}
    >
      <button
        type="button"
        role="menuitem"
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent"
        onClick={() => setShowFlyout(true)}
      >
        <Scissors size={14} />
        <span className="flex-1">Trim</span>
        <ChevronRight size={14} />
      </button>
      {showFlyout && (
        <div
          role="menu"
          aria-label="Trim"
          className={`absolute top-0 z-50 w-[240px] rounded-lg border border-white/20 bg-black/90 py-1 text-[13px] text-white shadow-xl ${openLeft ? "right-full" : "left-full"}`}
        >
          <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white/50">
            Transition to next clip
          </div>
          {isLast && (
            <div className="px-3 pb-1 text-xs text-white/50">
              {next
                ? `Next: ${next.clip.name} (top track). Dissolve or Fade moves it down here.`
                : (project?.uppers ?? []).length
                  ? "Your top-track video starts before this clip ends. Drag it to the end to blend into it."
                  : "This is the last clip, so there is nothing to blend into."}
            </div>
          )}
          <button
            type="button"
            role="menuitemradio"
            aria-checked={currentType === "none"}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent"
            disabled={isLast && !next}
            title={isLast && !next ? "There is no next clip" : undefined}
            onClick={() => handleSelect("none")}
          >
            <span className="w-4 flex items-center justify-center">
              {currentType === "none" && <Check size={14} />}
            </span>
            Cut
          </button>
          <button
            type="button"
            role="menuitemradio"
            aria-checked={currentType === "fade"}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent"
            disabled={isLast && !next}
            title={isLast && !next ? "There is no next clip" : undefined}
            onClick={() => handleSelect("fade")}
          >
            <span className="w-4 flex items-center justify-center">
              {currentType === "fade" && <Check size={14} />}
            </span>
            Dissolve
          </button>
          <button
            type="button"
            role="menuitemradio"
            aria-checked={currentType === "fadeblack"}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent"
            disabled={isLast && !next}
            title={isLast && !next ? "There is no next clip" : undefined}
            onClick={() => handleSelect("fadeblack")}
          >
            <span className="w-4 flex items-center justify-center">
              {currentType === "fadeblack" && <Check size={14} />}
            </span>
            Fade
          </button>
          <div className="mt-1 border-t border-white/10 pt-1">
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent"
              disabled={(project?.clips.length ?? 0) < 2}
              title={(project?.clips.length ?? 0) < 2 ? "Needs two clips" : "Loop this join and compare versions"}
              onClick={() => {
                onClose();
                useDropOff.getState().hide();
                useTryCut.getState().open(clipId, useEditor.getState().currentTime);
              }}
            >
              <span className="w-4" />
              Try the cut
            </button>
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={safe}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-white/10"
              title="Dragging a clip's edges snaps to words and warns you. Hold Option to drag freely."
              onClick={() => {
                onClose();
                useSafeTrim.getState().toggle();
                const text = safe ? "Safe trim is off." : "Safe trim is on: drag a clip's edge. Hold Option to drag freely.";
                useEditor.getState().setNotice(text);
              }}
            >
              <span className="flex w-4 items-center justify-center">{safe && <Check size={14} />}</span>
              Safe trim
            </button>
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-white/10"
              title="Add your TikTok retention graph and see where people left"
              onClick={() => {
                onClose();
                useTryCut.getState().close();
                useDropOff.getState().show();
              }}
            >
              <span className="w-4" />
              Viewer drop-off
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

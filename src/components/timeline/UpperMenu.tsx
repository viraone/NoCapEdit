"use client";

import { useEffect, useRef } from "react";
import { Check } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import { moveUpperToMain } from "@/lib/edit/upperEdit";
import { splitUpperAt, removeUpperPiece } from "@/lib/models/upper";
import { playRange } from "@/lib/edit/playRange";
import { useSafeTrim } from "@/lib/edit/safeTrimStore";
import { useDropOff } from "@/lib/edit/dropOffStore";
import { useTryCut } from "@/lib/edit/tryCutStore";

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds - mins * 60;
  return `${mins}:${secs.toFixed(1).padStart(4, "0")}`;
}

export function UpperMenu(props: {
  x: number;
  y: number;
  pieceId: string;
  onClose: () => void;
}) {
  const { x, y, pieceId, onClose } = props;
  const menuRef = useRef<HTMLDivElement>(null);

  const project = useEditor((s) => s.project);
  const currentTime = useEditor((s) => s.currentTime);
  const safeTrim = useSafeTrim();

  const uppers = project?.uppers ?? [];
  const piece = uppers.find((u) => u.clip.id === pieceId);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("pointerdown", handlePointerDown, true);

    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("pointerdown", handlePointerDown, true);
    };
  }, [onClose]);

  if (!piece) {
    return null;
  }

  const length = (piece.clip.outPoint - piece.clip.inPoint) / piece.clip.speed;
  const start = piece.start;

  const left = Math.max(4, Math.min(x, window.innerWidth - 310));
  const top = Math.max(4, Math.min(y, window.innerHeight - 360));

  const itemClasses =
    "flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-white/10 disabled:opacity-40";

  const handleSafeTrim = () => {
    onClose();
    safeTrim.toggle();
    const nextOn = !safeTrim.on;
    useEditor.getState().setNotice(
      nextOn
        ? "Safe trim is on: drag a clip's edge. Hold Option to drag freely."
        : "Safe trim is off."
    );
  };

  const handleDropOff = () => {
    onClose();
    useTryCut.getState().close();
    useDropOff.getState().show();
  };

  const handleMoveToBottom = () => {
    onClose();
    useEditor.getState().update(
      (p) => moveUpperToMain(p, pieceId),
      { history: true, ripple: true }
    );
    useEditor.getState().setNotice(
      "Moved to the bottom track. Right-click it, or the clip before it, for Trim."
    );
  };

  const handlePlayPiece = () => {
    onClose();
    playRange(start, start + length, false);
  };

  const handleLoopStart = () => {
    onClose();
    playRange(Math.max(0, start - 1.5), start + 1.5, true);
  };

  const canSplit =
    currentTime > start + 0.1 && currentTime < start + length - 0.1;

  const handleSplit = () => {
    onClose();
    const newUppers = splitUpperAt(uppers, currentTime);
    if (newUppers !== null) {
      useEditor.getState().update(
        (p) => {
          p.uppers = newUppers;
        },
        { history: true, ripple: true }
      );
    }
  };

  const handleRemove = () => {
    onClose();
    const newUppers = removeUpperPiece(uppers, pieceId);
    useEditor.getState().update(
      (p) => {
        p.uppers = newUppers;
      },
      { history: true, ripple: true }
    );
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Top track piece"
      className="fixed z-50 w-[300px] rounded-lg border border-white/20 bg-black/90 py-1 text-[13px] text-white shadow-xl"
      style={{ left, top }}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="px-3 py-1.5">
        <div>{piece.clip.name}</div>
        <div className="text-gray-400">
          {length.toFixed(1)} s · starts {formatTime(start)}
        </div>
      </div>

      <div className="px-3 py-1 text-xs text-gray-400">Trim</div>

      <button
        role="menuitemcheckbox"
        aria-checked={safeTrim.on}
        className={itemClasses}
        onClick={handleSafeTrim}
      >
        {safeTrim.on && <Check size={14} />}
        <span>Safe trim</span>
      </button>

      <button role="menuitem" className={itemClasses} onClick={handleDropOff}>
        Viewer drop-off
      </button>

      <button
        role="menuitem"
        className={itemClasses}
        onClick={handleMoveToBottom}
      >
        <div className="flex flex-col items-start">
          <span>Move to bottom track</span>
          <span className="text-xs text-gray-400">
            for Cut · Dissolve · Fade and Try the cut
          </span>
        </div>
      </button>

      <div className="my-1 h-px bg-white/10" />

      <button role="menuitem" className={itemClasses} onClick={handlePlayPiece}>
        Play just this piece
      </button>

      <button role="menuitem" className={itemClasses} onClick={handleLoopStart}>
        Loop 3 s around the start
      </button>

      <button
        role="menuitem"
        className={itemClasses}
        disabled={!canSplit}
        onClick={handleSplit}
      >
        Split at the playhead
      </button>

      <button role="menuitem" className={itemClasses} onClick={handleRemove}>
        Remove
      </button>
    </div>
  );
}

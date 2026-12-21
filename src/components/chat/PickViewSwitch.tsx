"use client";

import { useEffect } from "react";
import type { PickViewMode } from "@/lib/coach/pickView";

export function PickViewSwitch(props: {
  mode: PickViewMode;
  onChange: (mode: PickViewMode) => void;
  disabled?: boolean;
}) {
  const { mode, onChange, disabled } = props;

  return (
    <div
      data-testid="coach-view-switch"
      className="flex items-center gap-2"
    >
      <span className="text-[13px] text-coach-mute">Show in:</span>
      <div className="inline-flex rounded-lg border border-white/15 bg-white/5 p-0.5">
        <button
          type="button"
          data-testid="coach-view-panel"
          aria-pressed={mode === "panel"}
          disabled={disabled}
          onClick={() => onChange("panel")}
          className={
            "min-h-11 px-3 py-2 text-[13px] font-medium rounded-md transition-colors " +
            (mode === "panel"
              ? "bg-sys-blue text-white"
              : "text-coach-mute hover:text-white")
          }
        >
          Panel
        </button>
        <button
          type="button"
          data-testid="coach-view-timeline"
          aria-pressed={mode === "timeline"}
          disabled={disabled}
          onClick={() => onChange("timeline")}
          className={
            "min-h-11 px-3 py-2 text-[13px] font-medium rounded-md transition-colors " +
            (mode === "timeline"
              ? "bg-sys-blue text-white"
              : "text-coach-mute hover:text-white")
          }
        >
          Timeline
        </button>
      </div>
    </div>
  );
}

export function PickViewChoiceDialog(props: {
  open: boolean;
  onChoose: (mode: PickViewMode) => void;
  onCancel: () => void;
}) {
  const { open, onChoose, onCancel } = props;

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCancel();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="coach-view-dialog-title"
        data-testid="coach-view-dialog"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-white/15 bg-[#1c1c1e] p-5 text-white shadow-2xl"
      >
        <h2 id="coach-view-dialog-title" className="text-[17px] font-semibold">
          Where do you want to see the short video’s parts?
        </h2>
        <p className="text-[14px] text-coach-mute mt-1">
          You’ll only be asked this once. You can switch anytime.
        </p>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            data-testid="coach-choose-panel"
            onClick={() => onChoose("panel")}
            className="min-h-11 rounded-xl border border-white/15 bg-white/5 p-3 text-left hover:bg-white/10"
          >
            <div className="text-[14px] font-medium">In the panel</div>
            <div className="text-[13px] text-coach-mute mt-1">
              Today’s view on the right, with every part listed in one column.
            </div>
          </button>
          <button
            type="button"
            data-testid="coach-choose-timeline"
            onClick={() => onChoose("timeline")}
            className="min-h-11 rounded-xl border border-white/15 bg-white/5 p-3 text-left hover:bg-white/10"
          >
            <div className="text-[14px] font-medium">In the timeline</div>
            <div className="text-[13px] text-coach-mute mt-1">
              Coloured bands right over your original video. Click a band for its details; drag edges to trim.
            </div>
          </button>
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            data-testid="coach-choose-cancel"
            onClick={onCancel}
            className="min-h-11 px-4 py-2 text-[13px] font-medium rounded-lg text-coach-mute hover:text-white"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

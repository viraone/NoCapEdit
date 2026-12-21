"use client";

import { useEffect, type ReactNode } from "react";

export function CoachPartPopup(props: {
  open: boolean;
  title: string;
  color?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { open, title, color, onClose, children } = props;

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handler);
    return () => {
      window.removeEventListener("keydown", handler);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="coach-part-popup"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[85vh] flex flex-col rounded-2xl border border-white/15 bg-[#1c1c1e] text-white shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            {color && (
              <span
                className="inline-block h-3 w-3 rounded-full"
                style={{ backgroundColor: color }}
              />
            )}
            <span className="text-[15px] font-semibold">{title}</span>
          </div>
          <button
            type="button"
            data-testid="coach-part-popup-close"
            aria-label="Close"
            onClick={onClose}
            className="min-h-11 px-3 py-1.5 rounded-lg text-[14px] text-coach-mute hover:text-white"
          >
            Close
          </button>
        </div>
        <div className="overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}

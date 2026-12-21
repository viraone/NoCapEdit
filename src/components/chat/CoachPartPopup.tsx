"use client";

import { useEffect, type ReactNode } from "react";

export function CoachPartPopup(props: {
  open: boolean;
  title: string;
  color?: string;
  facts?: string;
  warnings?: string[];
  onClose: () => void;
  children: ReactNode;
}) {
  const { open, title, color, facts, warnings, onClose, children } = props;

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
        className="w-[min(760px,calc(100vw-32px))] max-w-full max-h-[88vh] flex flex-col rounded-2xl border border-white/15 bg-[#1c1c1e] text-white shadow-2xl overflow-hidden"
      >
        <div className="flex flex-wrap items-center gap-2.5 border-b border-white/10 px-5 py-3.5">
          {color && (
            <span
              className="h-3 w-3 rounded-full shrink-0"
              style={{ backgroundColor: color }}
            />
          )}
          <span className="text-[16px] font-semibold text-white">{title}</span>
          {facts && (
            <span data-testid="coach-popup-facts" className="text-[13px] text-coach-mute">
              {facts}
            </span>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {(warnings ?? []).map((w) => (
              <span
                key={w}
                data-testid="coach-popup-warning"
                className="inline-flex items-center gap-1 rounded-full border border-amber-400/45 bg-amber-500/15 px-2.5 py-0.5 text-[12px] font-medium text-amber-200"
              >
                ⚠ {w}
              </span>
            ))}
            <button
              type="button"
              data-testid="coach-part-popup-close"
              aria-label="Close"
              onClick={onClose}
              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-[15px] text-coach-mute hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sys-blue"
            >
              ✕
            </button>
          </div>
        </div>
        <div className="overflow-y-auto overflow-x-hidden p-5">{children}</div>
      </div>
    </div>
  );
}

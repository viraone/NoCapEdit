"use client";

import type { CSSProperties } from "react";
import { Check, ArrowRight, Download, RotateCw } from "lucide-react";

/** Shape shared by the glowing buttons. */
export const GLOW_CLASS =
  "flex min-h-[50px] flex-1 items-center justify-center gap-2.5 rounded-[14px] px-5 text-[15px] font-semibold transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50 disabled:hover:brightness-100";

export const GLOW_BLUE: CSSProperties = {
  backgroundImage: "linear-gradient(135deg, #3b82f6, #8b5cf6)",
  boxShadow: "0 8px 24px rgba(91,110,246,0.45), inset 0 1px 0 rgba(255,255,255,0.25)",
  color: "#ffffff",
};

export const GLOW_GREEN: CSSProperties = {
  backgroundImage: "linear-gradient(135deg, #22c55e, #14b8a6)",
  boxShadow: "0 8px 24px rgba(34,197,94,0.35), inset 0 1px 0 rgba(255,255,255,0.25)",
  color: "#04130a",
};

export function CoverActions(props: {
  saving: boolean;
  disabled: boolean;
  saved: boolean;
  nextLabel: string | null;
  onSave: () => void;
  onLook: () => void;
  onNext?: () => void;
}) {
  const { saving, disabled, saved, nextLabel, onSave, onLook, onNext } = props;
  const showNext = saved && !!onNext && !!nextLabel;

  return (
    <div data-cover-actions className="flex items-center gap-2.5">
      {showNext ? (
        <button
          type="button"
          data-cover-next
          onClick={onNext}
          onMouseDown={(e) => e.preventDefault()}
          className={GLOW_CLASS}
          style={GLOW_GREEN}
        >
          <Check size={18} strokeWidth={2.5} />
          <span>Saved · {nextLabel}</span>
          <ArrowRight size={18} />
        </button>
      ) : (
        <button
          type="button"
          data-cover-save
          disabled={disabled}
          onClick={onSave}
          onMouseDown={(e) => e.preventDefault()}
          className={GLOW_CLASS}
          style={GLOW_BLUE}
        >
          <Download size={18} />
          <span>
            {saving ? "Saving..." : saved ? "Save cover picture again" : "Save cover picture"}
          </span>
        </button>
      )}
      <button
        type="button"
        data-cover-run
        aria-label="Look again"
        title="Look again"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onLook}
        className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-[14px] border border-coach-edge bg-coach-raise text-white/80 transition hover:border-white/40 hover:text-white"
      >
        <RotateCw size={20} />
      </button>
    </div>
  );
}

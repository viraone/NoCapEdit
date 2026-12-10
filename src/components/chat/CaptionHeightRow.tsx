"use client";

import { useState } from "react";
import { Check, Sparkles } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { captionsTooLow, raiseCaptions } from "@/lib/coach/captionHeight";

export function CaptionHeightRow({ number }: { number: number }) {
  const project = useEditor((s) => s.project);
  const [fixed, setFixed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tooLow = project ? captionsTooLow(project) : false;
  if (!project) return null;
  if (!tooLow && !fixed) return null;

  const done = fixed && !tooLow;

  const handleClick = () => {
    if (activeMoment() !== null) {
      setError("Close the open moment first.");
      return;
    }
    setError(null);
    useEditor.getState().update((draft) => {
      raiseCaptions(draft);
    });
    setFixed(true);
  };

  return (
    <div className="mt-2">
      <div className="flex items-center gap-2.5 rounded-[10px] bg-coach-raise px-2.5 py-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1c2c4d] text-[#8fb8ff] text-[11px]">
          {number}
        </span>
        <span className={`flex-1 text-[12px] text-white${done ? " opacity-60" : ""}`}>
          Move the captions up so Instagram&apos;s buttons don&apos;t cover them.
        </span>
        {done ? (
          <span className="flex items-center gap-1 text-[12px] text-sys-green whitespace-nowrap">
            <Check size={12} />
            Done. Applied.
          </span>
        ) : (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleClick}
            className="flex items-center gap-1.5 rounded-lg border border-coach-edge bg-coach-bg px-2.5 py-1.5 text-[12px] text-white whitespace-nowrap"
          >
            <Sparkles size={12} />
            Fix with AI
          </button>
        )}
      </div>
      {error !== null && (
        <div className="mt-2 text-[13px] text-coach-bad">{error}</div>
      )}
    </div>
  );
}

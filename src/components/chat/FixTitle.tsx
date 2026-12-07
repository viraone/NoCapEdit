"use client";

import { useState } from "react";
import type { HookMeasures } from "@/lib/coach/hookMeasures";
import { titleSuggestion } from "@/lib/coach/fixPlans";
import { useEditor } from "@/store/editorStore";
import { putBanner, currentBanner } from "@/lib/coach/banner";
import { layoutClips } from "@/lib/models/timeline";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { FixConfirm } from "@/components/chat/FixConfirm";

export function FixTitle({ measures }: { measures: HookMeasures }) {
  const [words, setWords] = useState(titleSuggestion(measures));
  const project = useEditor((s) => s.project);
  const existingBanner = project ? currentBanner(project) : null;

  const onYes = (): string | null => {
    if (words.trim() === "") return "Type the words for the title first.";
    if (activeMoment() !== null) return "Close the open moment first.";
    const s = useEditor.getState();
    if (!s.project) return "Open a project first.";
    const duration = layoutClips(s.project.clips).reduce(
      (max, l) => Math.max(max, l.end),
      0,
    );
    s.update((draft) => putBanner(draft, words.trim(), false, duration, "chest"));
    s.seek(0);
    return null;
  };

  return (
    <FixConfirm
      summary={`Add this title at the start of the video: "${words.trim()}"${existingBanner ? ` This replaces the banner you added earlier ("${existingBanner.text}").` : ""}`}
      onYes={onYes}
    >
      <div className="text-[13px] text-coach-mute">
        Words for the title (it shows in the first second):
      </div>
      <input
        type="text"
        value={words}
        onChange={(e) => setWords(e.target.value)}
        maxLength={60}
        data-fix-title-input
        className="mt-1 w-full rounded bg-[#0f1218] px-2 py-1.5 text-[14px] text-white"
      />
      <div className="mt-1 text-[13px] text-coach-mute">
        Name one specific thing a viewer can picture, not a broad topic.
      </div>
    </FixConfirm>
  );
}

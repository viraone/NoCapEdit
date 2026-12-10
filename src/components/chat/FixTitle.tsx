"use client";

import { useState } from "react";
import type { HookMeasures } from "@/lib/coach/hookMeasures";
import { titleSuggestion } from "@/lib/coach/fixPlans";
import { holdTitle } from "@/lib/coach/hookRules";
import { useEditor } from "@/store/editorStore";
import { putBanner, currentBanner } from "@/lib/coach/banner";
import { layoutClips } from "@/lib/models/timeline";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { FixConfirm } from "@/components/chat/FixConfirm";

export function FixTitle({ measures }: { measures: HookMeasures }) {
  const [words, setWords] = useState(titleSuggestion(measures));
  const project = useEditor((s) => s.project);
  const existingBanner = project ? currentBanner(project) : null;

  const kind = measures.titleAtStart?.kind;
  const isHoldCase = kind === "late" || kind === "short";

  const texts = project
    ? project.overlays
        .filter(
          (o): o is Extract<typeof o, { kind: "text" }> => o.kind === "text"
        )
        .map((o) => ({ id: o.id, start: o.start, end: o.end, text: o.text }))
    : [];

  const duration = project
    ? layoutClips(project.clips).reduce((max, l) => Math.max(max, l.end), 0)
    : 0;

  const hold = isHoldCase ? holdTitle(texts, duration) : null;

  const onYes = (): string | null => {
    if (words.trim() === "") return "Type the words for the title first.";
    if (activeMoment() !== null) return "Close the open moment first.";
    const s = useEditor.getState();
    if (!s.project) return "Open a project first.";
    const dur = layoutClips(s.project.clips).reduce(
      (max, l) => Math.max(max, l.end),
      0,
    );
    s.update((draft) => putBanner(draft, words.trim(), false, dur, "chest"));
    s.seek(0);
    return null;
  };

  const onYesHold = (): string | null => {
    if (activeMoment() !== null) return "Close the open moment first.";
    const s = useEditor.getState();
    if (!s.project) return "Open a project first.";
    if (!hold) return null;
    s.update((draft) => {
      const overlay = draft.overlays.find((o) => o.id === hold.id);
      if (overlay && overlay.kind === "text") {
        overlay.start = hold.start;
        overlay.end = hold.end;
      }
    });
    s.seek(0);
    return null;
  };

  if (hold) {
    return (
      <FixConfirm
        summary="Keep my title on from the start"
        onYes={onYesHold}
        doneText="Done. Your title now starts at the first moment and stays at least 3 s. Press Measure again to check."
      />
    );
  }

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

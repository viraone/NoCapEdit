"use client";

import type { HookMeasures } from "@/lib/coach/hookMeasures";
import { quietStartCut } from "@/lib/coach/fixPlans";
import { useEditor } from "@/store/editorStore";
import { cutRange } from "@/lib/coach/edits";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { FixConfirm } from "@/components/chat/FixConfirm";
import { coachPrint } from "@/lib/coach/banner";
import { useCoach } from "@/lib/coach/coachStore";
import { usePromise } from "@/lib/coach/promiseStore";
import { openingKey } from "@/lib/coach/promise";

export function FixQuiet({ measures }: { measures: HookMeasures }) {
  const cut = quietStartCut(measures);

  if (cut === null) return null;

  const onYes = (): string | null => {
    if (cut === null) return "There is no quiet start to cut.";
    if (activeMoment() !== null) return "Close the open moment first.";
    const s = useEditor.getState();
    if (!s.project) return "Open a project first.";
    if (coachPrint(s.project) !== useCoach.getState().print) return "The video changed since this report. Press Measure again first.";
    let ok = false;
    s.update((draft) => {
      ok = cutRange(draft, 0, cut);
    });
    if (!ok) return "That part could not be cut. Try the Trim tool instead.";
    s.seek(0);
    
    const newProject = useEditor.getState().project;
    if (newProject) {
      usePromise.getState().lockOpening(newProject.id, openingKey(newProject));
    }
    
    return null;
  };

  return (
    <FixConfirm
      buttonLabel="Cut the quiet start"
      summary={`Cut the first ${cut} s (the quiet start) from the video. Everything after it moves earlier. If you added music, it will not move with the cut.`}
      onYes={onYes}
    />
  );
}

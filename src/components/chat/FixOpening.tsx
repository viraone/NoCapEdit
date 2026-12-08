"use client";

import { useEditor } from "@/store/editorStore";
import { cutRange } from "@/lib/coach/edits";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { FixConfirm } from "@/components/chat/FixConfirm";
import { coachPrint } from "@/lib/coach/banner";
import { useCoach } from "@/lib/coach/coachStore";
import { usePromise } from "@/lib/coach/promiseStore";
import { openingKey } from "@/lib/coach/promise";

export function FixOpening({ at }: { at: number }) {
  const onYes = (): string | null => {
    if (activeMoment() !== null) return "Close the open moment first.";
    const s = useEditor.getState();
    if (!s.project) return "Open a project first.";
    if (coachPrint(s.project) !== useCoach.getState().print) return "The video changed since this report. Press Measure again first.";
    
    let ok = false;
    s.update((draft) => {
      ok = cutRange(draft, 0, at);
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
      buttonLabel={`Start at ${at.toFixed(1)}s`}
      summary="Cuts the black screen and logo off the front. You can undo it."
      onYes={onYes}
    />
  );
}

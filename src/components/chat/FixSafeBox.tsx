"use client";

import { useEditor } from "@/store/editorStore";
import { moveTextIntoBox } from "@/lib/coach/safeBox";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { FixConfirm } from "@/components/chat/FixConfirm";
import { coachPrint } from "@/lib/coach/banner";
import { useCoach } from "@/lib/coach/coachStore";

export function FixSafeBox() {
  const onYes = (): string | null => {
    if (activeMoment() !== null) return "Close the open moment first.";
    const s = useEditor.getState();
    if (!s.project) return "Open a project first.";
    if (coachPrint(s.project) !== useCoach.getState().print) return "The video changed since this report. Press Measure again first.";

    let ok = false;
    s.update((draft) => {
      ok = moveTextIntoBox(draft);
    });
    if (!ok) return "All text is already inside the box. Press Measure again.";

    return null;
  };

  return (
    <FixConfirm
      buttonLabel="Move text into the box"
      summary="Moves titles and captions clear of TikTok's buttons. You can undo it."
      onYes={onYes}
    />
  );
}

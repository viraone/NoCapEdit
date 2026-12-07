"use client";

import { useRef, useState } from "react";
import { FixConfirm } from "@/components/chat/FixConfirm";
import { useEditor } from "@/store/editorStore";
import { useReelChat } from "@/lib/chat/chatStore";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { getProject } from "@/lib/storage/db";
import { recutReel } from "@/lib/edit/reelMaker";
import { whileBusy } from "@/lib/utils/busy";
import { coachPrint } from "@/lib/coach/banner";
import { useCoach } from "@/lib/coach/coachStore";

export function FixFace() {
  const setOpen = useReelChat((s) => s.setOpen);
  const [progress, setProgress] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const cancelledRef = useRef(false);

  const project = useEditor((s) => s.project);
  const isReel = !!project?.reel && !!project?.sourceProjectId;

  const onYesGuide = (): string | null => {
    if (activeMoment() !== null) return "Close the open moment first.";
    setOpen(false);
    useEditor.getState().setTool("reels");
    useEditor.getState().setPanelOpen(true);
    return null;
  };

  const onYesReel = async (): Promise<string | null> => {
    cancelledRef.current = false;
    const s = useEditor.getState();
    const project = s.project;
    if (!project) return "Open a project first.";
    if (activeMoment() !== null) return "Close the open moment first.";
    if (coachPrint(project) !== useCoach.getState().print) return "The video changed since this report. Press Measure again first.";

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await whileBusy(async () => {
        const source = await getProject(project.sourceProjectId!);
        if (!source) throw new Error("The original video is no longer on this device.");
        
        await recutReel({
          source,
          reel: project,
          signal: controller.signal,
          punchIns: false,
          framing: "waist",
          onProgress: (p) => {
            if (!cancelledRef.current) {
              setProgress(p.stage);
            }
          },
        });
        
        await useEditor.getState().loadProject(project.id);
      });
      return null;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "Cancelled. Nothing was changed.";
      return e instanceof Error ? e.message : String(e);
    } finally {
      abortRef.current = null;
      setProgress(null);
    }
  };

  if (!isReel) {
    return (
      <FixConfirm
        buttonLabel="Show me where"
        summary={'Close the coach and open the Reels tool, where "Framing" is set. Choose "Waist-up (best for Reels)", then press "Cut this reel again". Nothing in your video changes until you do that. If the performer is very small in the original video, zooming can only help so much.'}
        doneText="Opened the Reels tool. Look for Framing, choose Waist-up, then press Cut this reel again."
        onYes={onYesGuide}
      />
    );
  }

  return (
    <FixConfirm
      buttonLabel="Re-cut with Waist-up"
      summary="Re-cut this reel with Waist-up framing (the comic fills about two thirds of the frame, eyes in the top third). The reel's picture and captions are made again from the original video, so any edits you made to this reel's picture or captions are replaced. Punch-ins stay off. This takes about a minute."
      progress={progress}
      onCancel={() => {
        cancelledRef.current = true;
        abortRef.current?.abort();
        setProgress("Cancelling… this stops at the next safe point.");
      }}
      doneText="Done. This reel was re-cut with Waist-up framing. Press Measure again to see the new report. Undo may not bring back the old cut."
      onYes={onYesReel}
    />
  );
}

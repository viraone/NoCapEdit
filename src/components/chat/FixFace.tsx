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
import { recutHelps } from "@/lib/coach/recutHelps";
import { zoomOpening } from "@/lib/coach/faceZoom";
import { zoomRange } from "@/lib/chat/zoomRange";

export function FixFace() {
  const setOpen = useReelChat((s) => s.setOpen);
  const [progress, setProgress] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const cancelledRef = useRef(false);

  const project = useEditor((s) => s.project);
  const isReel = !!project?.reel && !!project?.sourceProjectId;

  const [guideError, setGuideError] = useState<string | null>(null);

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

  const onYesZoom = async (): Promise<string | null> => {
    const s = useEditor.getState();
    const project = s.project;
    if (!project) return "Open a project first.";
    if (activeMoment() !== null) return "Close the open moment first.";
    if (coachPrint(project) !== useCoach.getState().print) return "The video changed since this report. Press Measure again first.";

    let ok = false;
    useEditor.getState().update((draft) => {
      ok = zoomRange(draft, 0, 3);
    });
    return ok ? null : "There was nothing to zoom in on.";
  };

  const onYesOpening = async (): Promise<string | null> => {
    const s = useEditor.getState();
    const project = s.project;
    if (!project) return "Open a project first.";
    if (activeMoment() !== null) return "Close the open moment first.";
    if (coachPrint(project) !== useCoach.getState().print) return "The video changed since this report. Press Measure again first.";

    let ok = false;
    useEditor.getState().update((draft) => {
      ok = zoomOpening(draft);
    });
    return ok ? null : "The opening is too short to zoom.";
  };

  if (!isReel) {
    return (
      <div className="mt-2">
        <div className="text-[14px] text-white">
          The face is small in your opening. Zooming in on the first 3 seconds makes it bigger. This is one Undo step.
        </div>
        <FixConfirm
          buttonLabel="Zoom in on the opening"
          summary="Zoom in on the first 3 seconds so the face is bigger."
          progress={null}
          onCancel={() => {}}
          doneText="Done. The first 3 seconds are zoomed in. Press Undo to take it back, then press Measure again to check the new result."
          onYes={onYesOpening}
        />
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            data-fix-guide
            onClick={() => {
              if (activeMoment() !== null) {
                setGuideError("Close the open moment first.");
                return;
              }
              setGuideError(null);
              setOpen(false);
              useEditor.getState().setTool("reels");
              useEditor.getState().setPanelOpen(true);
            }}
            className="rounded bg-coach-raise px-3 py-1.5 text-[14px] font-medium text-white hover:bg-coach-raise/90"
          >
            Or make reels with waist-up framing
          </button>
        </div>
        {guideError !== null && (
          <div className="mt-2 text-[13px] text-coach-bad">{guideError}</div>
        )}
      </div>
    );
  }

  if (!recutHelps(project)) {
    const first = project!.clips[0];
    if (first?.reframe && first.reframe.zoom !== undefined && first.zoom > first.reframe.zoom * 1.1) {
      return (
        <div className="mt-2 text-[14px] text-white">The opening is zoomed in closer than Waist-up (Undo under the video takes it back). Zooming more would soften the picture, so if the face still looks small, try a different opening on the Openings tab.</div>
      );
    }
    return (
      <FixConfirm
        buttonLabel="Zoom in on the opening"
        summary="This reel is already framed Waist-up, so re-cutting it would change nothing. This zooms in a bit more for the first 3 seconds instead. Your captions and edits stay."
        progress={null}
        onCancel={() => {}}
        doneText="Done. The first 3 seconds are closer. Press Measure again to see the new report. Undo under the video takes it back."
        onYes={onYesZoom}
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

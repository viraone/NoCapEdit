"use client";
import { useEffect, useRef, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { engine } from "@/lib/playback/engine";
import { layoutClips } from "@/lib/models/timeline";
import { timelineMarks } from "@/lib/chat/timelineMarks";
import { previewPlan, skipTarget, type PreviewPlan } from "@/lib/chat/previewPlan";
import type { PlannedChange } from "@/lib/chat/changeTypes";

export function PreviewCutsButton({ changes }: { changes: PlannedChange[] }) {
  const project = useEditor((s) => s.project);
  const [previewing, setPreviewing] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const cuts = timelineMarks(changes).cuts;

  const stop = () => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (useEditor.getState().isPlaying) {
      engine.toggle();
    }
    setPreviewing(false);
  };

  useEffect(() => {
    return () => {
      // Only stop playback if this button's own preview is the one playing.
      if (intervalRef.current !== null) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
        if (useEditor.getState().isPlaying) {
          engine.toggle();
        }
      }
    };
  }, [changes]);

  if (cuts.length === 0) return null;

  const videoLength = project
    ? layoutClips(project.clips).reduce((max, l) => Math.max(max, l.end), 0)
    : 0;
  const plan: PreviewPlan | null = previewPlan(cuts, videoLength);
  if (!plan) return null;

  const start = () => {
    useEditor.getState().seek(plan.start);
    if (!useEditor.getState().isPlaying) {
      engine.toggle();
    }
    setPreviewing(true);
    intervalRef.current = setInterval(() => {
      const t = useEditor.getState().currentTime;
      const target = skipTarget(t, plan.skips);
      if (target !== null) {
        useEditor.getState().seek(target);
      }
      if (t >= plan.end) {
        stop();
      }
    }, 40);
  };

  return (
    <button
      type="button"
      data-chat-preview
      onClick={() => {
        if (previewing) {
          stop();
        } else {
          start();
        }
      }}
      className="rounded bg-sys-gray4 px-2 py-1 text-[12px] font-medium text-label-1 hover:bg-sys-gray4/80"
    >
      {previewing ? "Stop preview" : "Preview the cuts"}
    </button>
  );
}

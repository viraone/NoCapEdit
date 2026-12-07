"use client";

import { useRef, useState } from "react";
import { hasSpeechTrack } from "@/lib/speech/generateCaptions";
import { useEditor } from "@/store/editorStore";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { FixConfirm } from "@/components/chat/FixConfirm";
import { makeCaptionsNow } from "@/lib/coach/makeCaptions";

export function FixCaptions() {
  const [progress, setProgress] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const cancelledRef = useRef(false);

  const onYes = async (): Promise<string | null> => {
    cancelledRef.current = false;
    const s = useEditor.getState();
    const project = s.project;
    if (!project || !project.clips.length) return "Open a project first.";
    if (activeMoment() !== null) return "Close the open moment first.";
    if (!hasSpeechTrack(project.clips)) return "None of the clips has an audio track, so there is nothing to transcribe.";

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      return await makeCaptionsNow({
        signal: controller.signal,
        onProgress: (text) => {
          if (!cancelledRef.current) {
            setProgress(text);
          }
        },
      });
    } finally {
      abortRef.current = null;
      setProgress(null);
    }
  };

  return (
    <FixConfirm
      buttonLabel="Make captions"
      summary="Make captions for this video on your computer. The first time, it downloads a speech model, so it can take a few minutes. Keep the app open until it finishes."
      progress={progress}
      onCancel={() => {
        cancelledRef.current = true;
        abortRef.current?.abort();
        setProgress("Cancelling… this stops at the next safe point.");
      }}
      doneText="Done. Captions were added. Press Undo to take them back, then press Measure again to check the new result."
      onYes={onYes}
    />
  );
}

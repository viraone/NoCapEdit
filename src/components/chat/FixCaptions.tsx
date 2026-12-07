"use client";

import { useRef, useState } from "react";
import { DEFAULT_WHISPER_MODEL } from "@/lib/speech/transcriber";
import { CAPTION_RULES } from "@/lib/speech/captionBuilder";
import { getPreset } from "@/lib/captions/presets";
import { generateCaptions, applyGeneratedCaptions, hasSpeechTrack } from "@/lib/speech/generateCaptions";
import { useEditor } from "@/store/editorStore";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { FixConfirm } from "@/components/chat/FixConfirm";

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
    const cuesAtStart = project.cues;
    const clipsAtStart = project.clips;
    const language = project.captions.sourceLanguage && project.captions.sourceLanguage !== "auto" ? project.captions.sourceLanguage : "en";
    const rules = { ...CAPTION_RULES, maxWords: getPreset(project.subtitleStyle.presetId).wordsPerCue ?? CAPTION_RULES.maxWords };

    try {
      const g = await generateCaptions({
        clips: clipsAtStart,
        model: DEFAULT_WHISPER_MODEL,
        language,
        device: "auto",
        diarize: false,
        maxSpeakers: 3,
        rules,
        signal: controller.signal,
        onProgress: (p) => {
          if (!cancelledRef.current) {
            setProgress(p.message);
          }
        },
      });
      if (!g) return "No speech was found.";
      useEditor.getState().update((p) => void applyGeneratedCaptions(p, cuesAtStart, g, language, false, clipsAtStart));
      return null;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "Cancelled. Nothing was changed.";
      return e instanceof Error ? e.message : String(e);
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

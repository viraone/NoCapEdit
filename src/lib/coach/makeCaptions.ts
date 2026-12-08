import { DEFAULT_WHISPER_MODEL } from "@/lib/speech/transcriber";
import { CAPTION_RULES } from "@/lib/speech/captionBuilder";
import { getPreset } from "@/lib/captions/presets";
import { generateCaptions, applyGeneratedCaptions } from "@/lib/speech/generateCaptions";
import { useEditor } from "@/store/editorStore";
import { whileBusy } from "@/lib/utils/busy";
import { isTikTok } from "@/lib/coach/audience";
import { moveTextIntoBox } from "@/lib/coach/safeBox";

export async function makeCaptionsNow(opts: {
  signal: AbortSignal;
  onProgress: (text: string) => void;
}): Promise<string | null> {
  const s = useEditor.getState();
  const project = s.project;
  if (!project) return "Open a project first.";

  const cuesAtStart = project.cues;
  const clipsAtStart = project.clips;
  const language =
    project.captions.sourceLanguage && project.captions.sourceLanguage !== "auto"
      ? project.captions.sourceLanguage
      : "en";
  const rules = {
    ...CAPTION_RULES,
    maxWords: getPreset(project.subtitleStyle.presetId).wordsPerCue ?? CAPTION_RULES.maxWords,
  };

  try {
    await whileBusy(async () => {
      const g = await generateCaptions({
        clips: clipsAtStart,
        model: DEFAULT_WHISPER_MODEL,
        language,
        device: "auto",
        diarize: false,
        maxSpeakers: 3,
        rules,
        signal: opts.signal,
        onProgress: (p) => {
          opts.onProgress(p.message);
        },
      });
      if (!g) throw new Error("No speech was found.");
      const now = useEditor.getState().project;
      if (!now || now.id !== project.id) throw new Error("The video was closed before the captions finished. Nothing was changed.");
      useEditor.getState().update((p) => {
        applyGeneratedCaptions(p, cuesAtStart, g, language, false, clipsAtStart);
        if (isTikTok(p)) {
          moveTextIntoBox(p);
        }
      });
    });
    return null;
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return "Cancelled. Nothing was changed.";
    return e instanceof Error ? e.message : String(e);
  }
}

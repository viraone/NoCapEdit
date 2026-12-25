import { DEFAULT_WHISPER_MODEL } from "@/lib/speech/transcriber";
import { CAPTION_RULES } from "@/lib/speech/captionBuilder";
import { generateCaptions } from "@/lib/speech/generateCaptions";
import { useEditor } from "@/store/editorStore";
import { whileBusy } from "@/lib/utils/busy";
import { listenWindows, wordsToSource, type MendTarget } from "@/lib/chat/finishSentence";
import { mendProject, type MendResult } from "@/lib/chat/mendProject";
import { applyMySpellings } from "@/lib/captions/mySpellings";

export async function finishSentenceNow(opts: {
  targets: MendTarget[];
  signal: AbortSignal;
  onProgress: (text: string) => void;
  spell?: { from: string; to: string }[];
}): Promise<string | null> {
  const s = useEditor.getState();
  const project = s.project;
  if (!project) return "Open a project first.";

  const windows = listenWindows(project, opts.targets);
  if (windows.length === 0) return "That cut is no longer in the video.";

  const language =
    project.captions.sourceLanguage && project.captions.sourceLanguage !== "auto"
      ? project.captions.sourceLanguage
      : "en";

  try {
    opts.onProgress("Listening to the original around the cut…");
    let result: MendResult | null = null;

    await whileBusy(async () => {
      const g = await generateCaptions({
        clips: windows,
        model: DEFAULT_WHISPER_MODEL,
        language,
        device: "auto",
        diarize: false,
        maxSpeakers: 3,
        rules: CAPTION_RULES,
        signal: opts.signal,
        onProgress: (p) => {
          opts.onProgress(p.message);
        },
      });
      if (!g) throw new Error("No speech was found near that cut.");

      const now = useEditor.getState().project;
      if (!now || now.id !== project.id) {
        throw new Error("The video was closed before the sentence finished. Nothing was changed.");
      }

      const heard = wordsToSource(windows, g.cues);

      let maxWords = 4;
      if (project.cues.length > 0) {
        const first20 = project.cues.slice(0, 20);
        let largest = 0;
        for (const cue of first20) {
          if (cue.words && cue.words.length > largest) {
            largest = cue.words.length;
          }
        }
        maxWords = Math.max(2, Math.min(8, largest));
      }

      useEditor.getState().update((p) => {
        result = mendProject(p, opts.targets, heard, { maxWords, spell: opts.spell });
        p.cues = applyMySpellings(p.cues).cues;
      });
    });

    const r = result as MendResult | null;
    if (!r || r.moved.length === 0) {
      return r?.notes[0] || "The sentence is already whole there.";
    }
    return null;
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return "Cancelled. Nothing was changed.";
    return e instanceof Error ? e.message : String(e);
  }
}

import { useEditor } from "@/store/editorStore";
import { translateTexts } from "@/lib/speech/translator";
import { LANGUAGES } from "@/lib/speech/languages";
import { whileBusy } from "@/lib/utils/busy";
import { runJob } from "@/lib/chat/jobs";

function sortCues(cues: { id: string; start: number; end: number; text: string; translatedText?: string }[]) {
  return [...cues].sort((a, b) => a.start - b.start);
}

export async function translateCaptionsNow(target: string): Promise<{ ok: boolean; reason?: string }> {
  const s = useEditor.getState();
  const project = s.project;
  if (!project || project.cues.length === 0) {
    return { ok: false, reason: "There are no captions yet." };
  }

  const lang = LANGUAGES.find((l) => l.code === target);
  const name = lang ? lang.name : target;

  s.setNotice(`Translating the captions to ${name}…`);

  try {
    const outcome = await runJob("Translating the captions", async (signal) => {
      await whileBusy(async () => {
        const source = project.captions.sourceLanguage === "auto" ? "en" : project.captions.sourceLanguage;
        const sorted = sortCues(project.cues);
        const result = await translateTexts(sorted.map((c) => c.text), {
          source,
          target,
          signal,
          onProgress: (p) => {
            useEditor.getState().setNotice(`Translating the captions to ${name}: ${p.message}`);
          },
        });

        if (signal.aborted) {
          return;
        }

        useEditor.getState().update((p) => {
          p.cues.forEach((c) => {
            const i = sorted.findIndex((s) => s.id === c.id);
            if (i >= 0) {
              c.translatedText = result.translations[i];
            }
          });
          p.captions.showTranslated = true;
          p.captions.targetLanguage = target as typeof p.captions.targetLanguage;
        });
      });
    });

    if (outcome === "stopped") {
      useEditor.getState().setNotice("Stopped translating.");
      return { ok: false, reason: "Stopped." };
    }

    useEditor.getState().setNotice(`Captions translated to ${name}.`);
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    useEditor.getState().setNotice(`The captions could not be translated: ${message}`);
    return { ok: false, reason: message };
  }
}

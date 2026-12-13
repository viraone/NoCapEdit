import type { VideoProject } from "@/lib/models/project";
import { DEFAULT_WHISPER_MODEL } from "@/lib/speech/transcriber";
import { CAPTION_RULES } from "@/lib/speech/captionBuilder";
import { getPreset } from "@/lib/captions/presets";
import type { GenerateCaptionsOptions } from "@/lib/speech/generateCaptions";

export type Transcribe = (
  project: VideoProject,
  o: { signal?: AbortSignal; onProgress?: (message: string) => void }
) => Promise<{ start: number; end: number; text: string; words?: { start: number; end: number; text: string }[] }[]>;

const cache = new Map<string, { start: number; end: number; text: string; words?: { start: number; end: number; text: string }[] }[]>();

export function clipsKey(project: VideoProject): string {
  return project.clips
    .map((c) => `${c.assetId}:${c.inPoint}:${c.outPoint}:${c.speed}`)
    .join("|");
}

export function clearListenCache(): void {
  cache.clear();
}

export async function listenVideo(
  project: VideoProject,
  opts: {
    signal?: AbortSignal;
    onProgress?: (message: string) => void;
    transcribe?: Transcribe;
  }
): Promise<{ start: number; end: number; text: string; words?: { start: number; end: number; text: string }[] }[]> {
  const existing = project.cues.filter((c) => c.text && c.text.trim() !== "");
  if (existing.length > 0) {
    return existing.map((c) => ({ start: c.start, end: c.end, text: c.text, ...(c.words ? { words: c.words } : {}) }));
  }

  const key = clipsKey(project);
  const cached = cache.get(key);
  if (cached) return cached;

  const transcribe = opts.transcribe ?? defaultTranscribe;
  const result = await transcribe(project, {
    signal: opts.signal,
    onProgress: opts.onProgress,
  });
  cache.set(key, result);
  return result;
}

const defaultTranscribe: Transcribe = async (project, o) => {
  const { generateCaptions } = await import("@/lib/speech/generateCaptions");
  const language =
    project.captions.sourceLanguage && project.captions.sourceLanguage !== "auto"
      ? project.captions.sourceLanguage
      : "en";
  const rules = {
    ...CAPTION_RULES,
    maxWords: getPreset(project.subtitleStyle.presetId).wordsPerCue ?? CAPTION_RULES.maxWords,
  };
  const options: GenerateCaptionsOptions = {
    clips: project.clips,
    model: DEFAULT_WHISPER_MODEL,
    language,
    device: "auto",
    diarize: false,
    maxSpeakers: 3,
    rules,
    signal: o.signal,
    onProgress: (p) => {
      o.onProgress?.(p.message);
    },
  };
  const g = await generateCaptions(options);
  if (!g) return [];
  return g.cues.map((c) => ({ start: c.start, end: c.end, text: c.text, ...(c.words ? { words: c.words } : {}) }));
};

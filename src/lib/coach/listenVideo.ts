import type { VideoProject } from "@/lib/models/project";
import { DEFAULT_WHISPER_MODEL } from "@/lib/speech/transcriber";
import { CAPTION_RULES } from "@/lib/speech/captionBuilder";
import { getPreset } from "@/lib/captions/presets";
import type { GenerateCaptionsOptions } from "@/lib/speech/generateCaptions";
import type { TranscriptRecord } from "@/lib/storage/db";

export type Transcribe = (
  project: VideoProject,
  o: { signal?: AbortSignal; onProgress?: (message: string) => void }
) => Promise<{ start: number; end: number; text: string; words?: { start: number; end: number; text: string }[] }[]>;

export type TranscriptStore = {
  get(projectId: string): Promise<TranscriptRecord | undefined>;
  put(record: TranscriptRecord): Promise<void>;
};

const cache = new Map<string, { start: number; end: number; text: string; words?: { start: number; end: number; text: string }[] }[]>();

export function clipsKey(project: VideoProject): string {
  return project.clips
    .map((c) => `${c.assetId}:${c.inPoint}:${c.outPoint}:${c.speed}`)
    .join("|");
}

export function captionLanguage(project: VideoProject): string {
  return project.captions.sourceLanguage && project.captions.sourceLanguage !== "auto"
    ? project.captions.sourceLanguage
    : "en";
}

export function captionMaxWords(project: VideoProject): number {
  return getPreset(project.subtitleStyle.presetId).wordsPerCue ?? CAPTION_RULES.maxWords;
}

export function transcriptKey(project: VideoProject): string {
  return `${clipsKey(project)}#${captionLanguage(project)}#${DEFAULT_WHISPER_MODEL}#${captionMaxWords(project)}`;
}

export function clearListenCache(): void {
  cache.clear();
}

const defaultStore: TranscriptStore = {
  async get(projectId: string) {
    const { getTranscript } = await import("@/lib/storage/db");
    return getTranscript(projectId);
  },
  async put(record: TranscriptRecord) {
    const { putTranscript } = await import("@/lib/storage/db");
    await putTranscript(record);
  },
};

export async function listenVideo(
  project: VideoProject,
  opts: {
    signal?: AbortSignal;
    onProgress?: (message: string) => void;
    transcribe?: Transcribe;
    store?: TranscriptStore;
    ignoreCues?: boolean;
  }
): Promise<{ start: number; end: number; text: string; words?: { start: number; end: number; text: string }[] }[]> {
  if (!opts.ignoreCues) {
    const existing = project.cues.filter((c) => c.text && c.text.trim() !== "");
    if (existing.length > 0) {
      return existing.map((c) => ({ start: c.start, end: c.end, text: c.text, ...(c.words ? { words: c.words } : {}) }));
    }
  }

  const key = transcriptKey(project);
  const cached = cache.get(key);
  if (cached) return cached;

  const store = opts.store ?? defaultStore;
  try {
    const record = await store.get(project.id);
    if (record && record.key === key && record.cues.length > 0) {
      cache.set(key, record.cues);
      return record.cues;
    }
  } catch {
    // treat as a miss
  }

  const transcribe = opts.transcribe ?? defaultTranscribe;
  const result = await transcribe(project, {
    signal: opts.signal,
    onProgress: opts.onProgress,
  });
  cache.set(key, result);

  if (result.length > 0) {
    try {
      await store.put({ projectId: project.id, key, cues: result, savedAt: Date.now() });
    } catch {
      // saving is a bonus; never fail the coach
    }
  }

  return result;
}

const defaultTranscribe: Transcribe = async (project, o) => {
  const { generateCaptions } = await import("@/lib/speech/generateCaptions");
  const language = captionLanguage(project);
  const rules = {
    ...CAPTION_RULES,
    maxWords: captionMaxWords(project),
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

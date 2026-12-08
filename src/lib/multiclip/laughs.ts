import { findLaughMoments, toSoundFrame, type SoundFrame } from "@/lib/recap/laughMoments";
import { YAMNET_URL, SOUND_NAMES } from "@/lib/recap/findLaughs";
import { withBase } from "@/lib/basePath";

const CHUNK = 15600 * 60;
const SAMPLE_RATE = 16000;

export async function findLaughsInSamples(
  samples: Float32Array,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal
): Promise<{ start: number; end: number }[]> {
  let classifier: { classify: (samples: Float32Array, sampleRate: number) => { timestampMs?: number; classifications: { categories: { categoryName: string; score: number }[] }[] }[]; close: () => void } | null = null;

  try {
    const { FilesetResolver, AudioClassifier } = await import("@mediapipe/tasks-audio");
    const files = await FilesetResolver.forAudioTasks(withBase("/mediapipe/wasm"));
    classifier = await AudioClassifier.createFromOptions(files, {
      baseOptions: { modelAssetPath: YAMNET_URL },
      categoryAllowlist: SOUND_NAMES,
    });

    const totalSamples = samples.length;
    const frames: SoundFrame[] = [];

    for (let offset = 0; offset < totalSamples; offset += CHUNK) {
      const chunk = samples.subarray(offset, Math.min(offset + CHUNK, totalSamples));
      if (chunk.length < SAMPLE_RATE) {
        continue;
      }

      const results = classifier.classify(chunk, SAMPLE_RATE);
      for (const result of results) {
        const time = offset / SAMPLE_RATE + (result.timestampMs ?? 0) / 1000;
        frames.push(toSoundFrame(time, result.classifications[0]?.categories ?? []));
      }

      const fraction = Math.min(1, (offset + chunk.length) / totalSamples);
      onProgress?.(fraction);
      await new Promise((r) => setTimeout(r, 0));
      if (signal?.aborted) {
        throw signal.reason;
      }
    }

    const moments = findLaughMoments(frames, { threshold: 0.1, frameLength: 0.975 });
    return moments.map((m) => ({ start: m.start, end: m.end })).sort((a, b) => a.start - b.start);
  } finally {
    if (classifier) {
      classifier.close();
    }
  }
}

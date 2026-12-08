import { readSoundAnotherWay } from "@/lib/ffmpeg/soundFallback";
import { decodeAudio, SPEECH_SAMPLE_RATE, type DecodedAudio } from "@/lib/ffmpeg/waveform";
import { savePeaksIfMissing } from "@/lib/media/savePeaks";

const cache = new Map<string, Promise<DecodedAudio | null>>();
const MAX_ENTRIES = 3;

/** Decodes (once) the 16 kHz mono audio of an asset for speech recognition. */
export function getSpeechAudio(assetId: string, blob: Blob, onProgress?: (fraction: number) => void): Promise<DecodedAudio | null> {
  const hit = cache.get(assetId);
  if (hit) return hit;
  const p = decodeAudio(blob, undefined, onProgress)
    .catch(() => null)
    .then((d) => d ?? readSoundAnotherWay(blob, SPEECH_SAMPLE_RATE, onProgress));
  // A failure is not remembered, so pressing the button again really tries again.
  void p.then((d) => d || cache.delete(assetId));
  // The timeline waveform comes from the same samples, so a file import skipped gets one now.
  void p.then((d) => d && savePeaksIfMissing(assetId, d)).catch(() => undefined);
  cache.set(assetId, p);
  if (cache.size > MAX_ENTRIES) {
    const first = cache.keys().next().value;
    if (first) cache.delete(first);
  }
  return p;
}

export function forgetSpeechAudio(assetId: string) {
  cache.delete(assetId);
}

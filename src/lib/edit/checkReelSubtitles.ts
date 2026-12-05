import type { VideoProject } from "@/lib/models/project";
import { scanForSubtitles } from "@/lib/captions/scanSubtitles";
import { clipsSignature, readMemory, saveFound } from "@/lib/edit/reelSubtitles";

export async function checkReelSubtitles(
  source: VideoProject,
  opts: { signal?: AbortSignal; onProgress?: (fraction: number) => void } = {},
): Promise<void> {
  const sig = clipsSignature(source.clips);
  const memory = readMemory(source.id, sig);
  if (memory.found || memory.choice !== null) return;

  const verdict = await scanForSubtitles(source, {
    signal: opts.signal,
    onProgress: (done, total) => opts.onProgress?.(total > 0 ? done / total : 0),
  });

  if (verdict) saveFound(source.id, sig, verdict);
}

/** A kept part's start comes from a caption word time, which runs late, so the first word is clipped. This moves each such start earlier, to where the sound begins. */
import { decodeAudio } from "@/lib/ffmpeg/waveform";
import { getAsset } from "@/lib/storage/db";
import { layoutClips } from "@/lib/models/timeline";
import type { Clip, VideoProject } from "@/lib/models/project";
import { soundStart } from "@/lib/chat/soundStart";

export interface Sound { samples: Float32Array; sampleRate: number }
interface Stretch { from: number; to: number }
interface Word { start: number; end: number }

/** Pure. `ranges` are the stretches a cut removes (timeline seconds). Each one's end is moved earlier to where the kept part's first sound begins. `sounds` is keyed by clip.assetId. A start never moves earlier than the end of the caption word before it. */
export function earlierStarts(clips: Clip[], ranges: Stretch[], sounds: Record<string, Sound | undefined>, words: Word[]): { ranges: Stretch[]; moved: number } {
  if (words.length === 0) {
    return { ranges: ranges.map((r) => ({ from: r.from, to: r.to })), moved: 0 };
  }
  const lay = layoutClips(clips);
  let total = 0;
  for (const l of lay) {
    if (l.end > total) total = l.end;
  }
  let moved = 0;
  const out = ranges.map((r) => {
    const T = r.to;
    if (T >= total - 0.01) return { from: r.from, to: r.to };
    const l = lay.find((x) => x.start <= T && T < x.end);
    if (!l) return { from: r.from, to: r.to };
    const sound = sounds[l.clip.assetId];
    if (!sound) return { from: r.from, to: r.to };
    const speed = l.clip.speed || 1;
    const src = l.clip.inPoint + (T - l.start) * speed;
    const early = soundStart(sound.samples, sound.sampleRate, src);
    const gain = (src - early) / speed;
    if (gain < 0.03) return { from: r.from, to: r.to };
    let floor = 0;
    for (const w of words) {
      if (w.start < T) {
        const candidate = Math.min(w.end, T);
        if (candidate > floor) floor = candidate;
      }
    }
    const newEnd = Math.max(T - gain, l.start, r.from, floor);
    if (T - newEnd < 0.03) return { from: r.from, to: r.to };
    if (newEnd - r.from < 0.05) return { from: r.from, to: r.to };
    moved += 1;
    return { from: r.from, to: Math.round(newEnd * 100) / 100 };
  });
  return { ranges: out, moved };
}

/** The same cut with each kept part starting where its first sound begins. Unchanged when the sound cannot be read. */
export async function startsOnSound<T extends { ranges: Stretch[] }>(project: VideoProject, change: T, words: Word[] = []): Promise<{ change: T; moved: number }> {
  if (words.length === 0) return { change, moved: 0 };
  try {
    const lay = layoutClips(project.clips);
    const sounds: Record<string, Sound | undefined> = {};
    for (const r of change.ranges) {
      const T = r.to;
      const l = lay.find((x) => x.start <= T && T < x.end);
      if (!l) continue;
      const assetId = l.clip.assetId;
      if (assetId in sounds) continue;
      const blob = (await getAsset(assetId))?.blob;
      const sound = blob ? await decodeAudio(blob) : null;
      sounds[assetId] = sound ? { samples: sound.samples, sampleRate: sound.sampleRate } : undefined;
    }
    const got = earlierStarts(project.clips, change.ranges, sounds, words);
    if (got.moved === 0) return { change, moved: 0 };
    return { change: { ...change, ranges: got.ranges }, moved: got.moved };
  } catch {
    return { change, moved: 0 };
  }
}

/** True when a "keep these parts" request carries the producer's quoted words for at least one part. */
export function hasQuotedPart(raw: Record<string, unknown>): boolean {
  const keep = raw.keep;
  if (!Array.isArray(keep)) return false;
  return keep.some((item) => {
    if (item === null || typeof item !== "object") return false;
    const quote = (item as Record<string, unknown>).quote;
    return typeof quote === "string" && quote.trim().length > 0;
  });
}

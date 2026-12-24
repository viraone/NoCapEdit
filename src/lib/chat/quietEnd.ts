/** A longer ending must not run into the next sentence: it stops in the pause before it. */
import { decodeAudio } from "@/lib/ffmpeg/waveform";
import { getAsset } from "@/lib/storage/db";
import type { VideoProject } from "@/lib/models/project";

const STEP = 0.02;
const QUIET_DB = -45;
const VOICE_DB = -40;
const PAUSE = 0.12;

/** How many of the `add` seconds after `from` can be taken before sound starts again after a pause. */
export function quietAdd(samples: Float32Array, rate: number, from: number, add: number): number {
  const size = Math.round(rate * STEP);
  let quiet = 0;
  for (let t = Math.max(0, from - PAUSE); t < from + add; t += STEP) {
    const at = Math.round(t * rate);
    if (at + size > samples.length) break;
    let sum = 0;
    for (let i = at; i < at + size; i++) sum += samples[i] * samples[i];
    const db = 10 * Math.log10(sum / size + 1e-12);
    if (db < QUIET_DB) quiet += STEP;
    else if (quiet >= PAUSE && db >= VOICE_DB) return Math.max(0, t - 0.05 - from);
    else if (db >= VOICE_DB) quiet = 0;
  }
  return add;
}

interface Longer { clipId: string; end: number; summary: string }

/** The same change with its ending held to the pause. Unchanged when the sound cannot be read. */
export async function endAtPause<T extends Longer>(project: VideoProject, change: T): Promise<T> {
  const clip = project.clips.find((c) => c.id === change.clipId);
  if (!clip || !(change.end > 0)) return change;
  try {
    const blob = (await getAsset(clip.assetId))?.blob;
    const sound = blob ? await decodeAudio(blob) : null;
    if (!sound) return change;
    const end = Math.round((quietAdd(sound.samples, sound.sampleRate, clip.outPoint, change.end * clip.speed) / clip.speed) * 100) / 100;
    if (end >= change.end) return change;
    return { ...change, end, summary: `${change.summary} (the ending goes ${end} s further, not ${change.end} s: the next sentence starts there)` };
  } catch {
    return change;
  }
}

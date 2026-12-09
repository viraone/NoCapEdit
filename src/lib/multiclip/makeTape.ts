import {
  Input,
  ALL_FORMATS,
  BlobSource,
  VideoSampleSink,
  Output,
  Mp4OutputFormat,
  StreamTarget,
  CanvasSource,
  AudioBufferSource,
} from "mediabunny";
import type { InputVideoTrack } from "mediabunny";
import type { ShotList } from "./shotList";
import type { Range } from "./shotRules";
import { placeShot, framesForShot } from "./tapeFrames";
import { BlockMixer, OUT_RATE } from "./tapeMix";
import { openSound } from "./tapeSound";
import type { SoundSetup } from "./tapeSound";

export const TAPE_WIDTH = 1920;
export const TAPE_HEIGHT = 1080;

export function tapeSupport(): { ok: boolean; reason?: string } {
  const hasVideoEncoder = typeof VideoEncoder !== "undefined";
  const hasAudioEncoder = typeof AudioEncoder !== "undefined";
  const hasAudioBuffer = typeof AudioBuffer !== "undefined";
  const hasStorage = typeof navigator !== "undefined" && !!navigator.storage?.getDirectory;
  const hasCreateWritable =
    typeof FileSystemFileHandle !== "undefined" &&
    "createWritable" in FileSystemFileHandle.prototype;
  if (hasVideoEncoder && hasAudioEncoder && hasAudioBuffer && hasStorage && hasCreateWritable) {
    return { ok: true };
  }
  return { ok: false, reason: "Making the tape needs Chrome or Edge on a computer." };
}

export interface TapeProgress {
  stage: "sound" | "video" | "checking";
  seconds: number;
  total: number;
}

export interface TapeInput {
  list: ShotList;
  blobs: Record<string, Blob>;
  offsets: Record<string, number>;
  durations: Record<string, number>;
  laughs: Range[];
  fps: 24 | 25 | 30;
  onProgress?: (p: TapeProgress) => void;
  signal?: AbortSignal;
}

export interface TapeResult {
  file: File;
  name: string;
  seconds: number;
  frames: number;
  warnings: string[];
}

interface PictureEntry {
  input: Input;
  track: InputVideoTrack;
  sink: VideoSampleSink;
}

export async function removeTape(name: string): Promise<void> {
  try {
    const root = await navigator.storage.getDirectory();
    await root.removeEntry(name);
  } catch {
    // ignore
  }
}

async function openPictures(
  list: ShotList,
  blobs: Record<string, Blob>,
): Promise<Map<string, PictureEntry>> {
  const map = new Map<string, PictureEntry>();
  const ids = new Set<string>();
  for (const shot of list.shots) ids.add(shot.clipId);
  for (const id of ids) {
    const blob = blobs[id];
    if (!blob) continue;
    const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
    const track = await input.getPrimaryVideoTrack();
    if (!track) {
      await input.dispose();
      continue;
    }
    const sink = new VideoSampleSink(track);
    map.set(id, { input, track, sink });
  }
  return map;
}

export async function makeTape(input: TapeInput): Promise<TapeResult> {
  const support = tapeSupport();
  if (!support.ok) throw new Error(support.reason);

  const { list, blobs, offsets, durations, laughs, fps, onProgress, signal } = input;
  const total = list.end - list.start;
  if (total <= 0 || list.shots.length === 0) {
    throw new Error("There is nothing to put on the tape.");
  }

  let sound: SoundSetup | null = null;
  let pictures: Map<string, PictureEntry> | null = null;
  let output: Output | null = null;
  let name: string | null = null;
  let handle: FileSystemFileHandle | null = null;

  try {
    onProgress?.({ stage: "sound", seconds: 0, total });
    sound = await openSound({ list, blobs, offsets, laughs, signal });
    const warnings = [...sound.warnings];
    const mixer = new BlockMixer(sound.sources, list.start);

    pictures = await openPictures(list, blobs);

    name = `nocap-tape-${Date.now()}.mp4`;
    const root = await navigator.storage.getDirectory();
    handle = await root.getFileHandle(name, { create: true });
    const writable = await handle.createWritable();
    output = new Output({
      format: new Mp4OutputFormat({ fastStart: false }),
      target: new StreamTarget(writable, { chunked: true }),
    });

    const canvas = document.createElement("canvas");
    canvas.width = TAPE_WIDTH;
    canvas.height = TAPE_HEIGHT;
    const ctx = canvas.getContext("2d")!;

    const videoSource = new CanvasSource(canvas, { codec: "avc", bitrate: 8e6 });
    const audioSource = new AudioBufferSource({ codec: "aac", bitrate: 192000 });
    output.addVideoTrack(videoSource, { frameRate: fps });
    output.addAudioTrack(audioSource);
    await output.start();

    let blocksWritten = 0;
    let frame = 0;
    let missing = 0;

    const writeBlock = async (index: number): Promise<void> => {
      const samples = await mixer.nextBlock();
      const remaining = total - index;
      const length = Math.min(OUT_RATE, Math.max(1, Math.round(remaining * OUT_RATE)));
      const buffer = new AudioBuffer({ numberOfChannels: 2, sampleRate: OUT_RATE, length });
      const slice = samples.slice(0, length);
      buffer.copyToChannel(slice, 0);
      buffer.copyToChannel(slice, 1);
      await audioSource.add(buffer);
      blocksWritten++;
    };

    for (const shot of list.shots) {
      const entry = pictures.get(shot.clipId);
      const offset = offsets[shot.clipId] ?? 0;
      const maxSource = Math.max(0, (durations[shot.clipId] ?? 0) - 1 / fps);
      const { first, count, sourceTimes } = framesForShot(shot, list.start, fps, offset, maxSource);

      if (!entry) {
        for (let i = 0; i < count; i++) {
          const f = first + i;
          if (signal?.aborted) throw new DOMException("Stopped", "AbortError");
          if (f % fps === 0) {
            await writeBlock(f / fps);
            onProgress?.({ stage: "video", seconds: f / fps, total });
          }
          await videoSource.add(f / fps, 1 / fps);
          frame = f + 1;
        }
        missing += count;
        continue;
      }

      const place = placeShot(entry.track.displayWidth, entry.track.displayHeight, shot.crop, TAPE_WIDTH, TAPE_HEIGHT);
      let i = 0;
      for await (const sample of entry.sink.samplesAtTimestamps(sourceTimes)) {
        const f = first + i;
        if (signal?.aborted) throw new DOMException("Stopped", "AbortError");
        if (sample) {
          if (place.dx > 0 || place.dy > 0) {
            ctx.fillStyle = "#000";
            ctx.fillRect(0, 0, TAPE_WIDTH, TAPE_HEIGHT);
          }
          sample.draw(ctx, place.sx, place.sy, place.sw, place.sh, place.dx, place.dy, place.dw, place.dh);
          sample.close();
        } else {
          missing++;
        }
        if (f % fps === 0) {
          await writeBlock(f / fps);
          onProgress?.({ stage: "video", seconds: f / fps, total });
        }
        await videoSource.add(f / fps, 1 / fps);
        frame = f + 1;
        i++;
      }
    }

    while (blocksWritten < Math.ceil(total)) {
      await writeBlock(blocksWritten);
    }

    onProgress?.({ stage: "checking", seconds: total, total });
    await output.finalize();
    sound.close();
    for (const entry of pictures.values()) {
      void entry.input.dispose();
    }

    const file = await handle.getFile();
    const check = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const duration = await check.computeDuration();
    const videoTrack = await check.getPrimaryVideoTrack();
    const audioTrack = await check.getPrimaryAudioTrack();
    await check.dispose();

    if (!videoTrack || Math.abs(duration - total) > 1.5) {
      await removeTape(name);
      throw new Error("The tape came out the wrong length. Please try again.");
    }

    if (sound.sources.length === 0 || !audioTrack) {
      warnings.push("The tape has no sound.");
    }
    if (missing > 0) {
      warnings.push(
        `${missing} pictures were held from the picture before because that camera had nothing there.`,
      );
    }

    return { file, name, seconds: duration, frames: frame, warnings };
  } catch (err) {
    sound?.close();
    if (pictures) {
      for (const entry of pictures.values()) {
        void entry.input.dispose();
      }
    }
    if (output) {
      try {
        await output.cancel();
      } catch {
        // ignore
      }
    }
    if (name) {
      await removeTape(name);
    }
    throw err;
  }
}

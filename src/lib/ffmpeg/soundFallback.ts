/**
 * A second way to read a video's sound, for when the browser's own readers cannot. ffmpeg reads the
 * file where it is (mounted, never copied into memory), so size is not a limit. Why the first way
 * failed goes into the error log.
 */
import { recordProblem } from "@/lib/errors/problemLog";
import { loadFFmpeg } from "./loader";
import type { DecodedAudio } from "./waveform";

const DIR = "/sound-in";
const OUT = "sound.f32";

/** The file's sound as the browser sees it, for the log. null = the file really has none. */
async function describeSound(blob: Blob): Promise<string | null> {
  try {
    const mb = await import("mediabunny");
    const input = new mb.Input({ source: new mb.BlobSource(blob), formats: mb.ALL_FORMATS });
    const track = await input.getPrimaryAudioTrack();
    const said = track ? `${await track.getCodec()}, browser can read it: ${await track.canDecode()}` : null;
    input.dispose();
    return said;
  } catch (e) {
    return `unknown (${String(e)})`;
  }
}

let turn: Promise<unknown> = Promise.resolve();

/** One file at a time: they share the engine and its working file names. */
export function readSoundAnotherWay(blob: Blob, sampleRate: number, onProgress?: (fraction: number) => void): Promise<DecodedAudio | null> {
  const next = turn.then(() => readNow(blob, sampleRate, onProgress));
  turn = next.catch(() => undefined);
  return next;
}

async function readNow(blob: Blob, sampleRate: number, onProgress?: (fraction: number) => void): Promise<DecodedAudio | null> {
  const sound = await describeSound(blob);
  if (sound === null) return null;
  const facts = { sound, fileMB: Math.round(blob.size / 1e6), fileType: blob.type };
  const log: string[] = [];
  const onLog = ({ message }: { message: string }) => void (/Audio:|error|invalid/i.test(message) && log.push(message.trim()));
  const onStep = ({ progress }: { progress: number }) => onProgress?.(Math.max(0, Math.min(0.99, progress)));
  try {
    const { ffmpeg, info } = await loadFFmpeg();
    if (info.native) throw new Error("No second reader in the desktop app.");
    ffmpeg.on("log", onLog);
    ffmpeg.on("progress", onStep);
    try {
      await ffmpeg.createDir(DIR);
      // The package names this only as a type, so the plain word is passed.
      await ffmpeg.mount("WORKERFS" as Parameters<typeof ffmpeg.mount>[0], { blobs: [{ name: "input", data: blob }] }, DIR);
      const code = await ffmpeg.exec(["-i", `${DIR}/input`, "-vn", "-ac", "1", "-ar", String(sampleRate), "-f", "f32le", OUT], 15 * 60 * 1000);
      const data = code === 0 ? await ffmpeg.readFile(OUT) : null;
      if (!data || typeof data === "string" || data.byteLength < 4) throw new Error(`ffmpeg stopped (${code})`);
      const samples = new Float32Array(data.buffer, data.byteOffset, Math.floor(data.byteLength / 4));
      recordProblem("Sound read the second way", "The browser could not read this sound; ffmpeg did.", facts);
      return { samples, sampleRate, duration: samples.length / sampleRate };
    } finally {
      ffmpeg.off("log", onLog);
      ffmpeg.off("progress", onStep);
      for (const undo of [() => ffmpeg.deleteFile(OUT), () => ffmpeg.unmount(DIR), () => ffmpeg.deleteDir(DIR)]) await undo().catch(() => undefined);
    }
  } catch (e) {
    recordProblem("The sound could not be read", String(e), { ...facts, ffmpeg: log.slice(-4).join(" | ") });
    return null;
  }
}

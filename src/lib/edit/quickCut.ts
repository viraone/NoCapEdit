import {
  ALL_FORMATS,
  BlobSource,
  BufferSource,
  BufferTarget,
  Conversion,
  Input,
  Mp4InputFormat,
  Mp4OutputFormat,
  Output,
  QuickTimeInputFormat,
} from "mediabunny";
import type { ConversionOptions } from "mediabunny";

export type CutMethod = "copy" | "hardware" | "ffmpeg";

export interface CutSource {
  container: "mp4" | "mov" | "other";
  videoCodec: string | null;
  audioCodec: string | null;
  hasAudio: boolean;
  rotation: number;
  hdr: boolean;
}

export function planCut(s: CutSource): CutMethod {
  if (s.container === "other") return "ffmpeg";
  if (s.videoCodec === null) return "ffmpeg";
  if (s.hdr) return "ffmpeg";
  if (s.hasAudio && s.audioCodec === null) return "ffmpeg";
  if (s.hasAudio && s.audioCodec !== "aac") return "ffmpeg";
  if (s.videoCodec === "avc" && s.rotation === 0 && (!s.hasAudio || s.audioCodec === "aac")) {
    return "copy";
  }
  return "hardware";
}

export function cutBitrate(width: number, height: number): number {
  const px = width * height;
  if (px <= 1280 * 720) return 8_000_000;
  if (px <= 1920 * 1080) return 14_000_000;
  return 35_000_000;
}

export function cutLooksRight(
  got: { duration: number; width: number; height: number; hasAudio: boolean },
  want: { seconds: number; width: number; height: number; hasAudio: boolean },
): boolean {
  if (Math.abs(got.duration - want.seconds) > 0.25) return false;
  if (got.width !== want.width) return false;
  if (got.height !== want.height) return false;
  if (got.hasAudio !== want.hasAudio) return false;
  return true;
}

function copyConfig(): Pick<ConversionOptions, "copy" | "video" | "audio"> {
  return { copy: { mode: "forced" }, video: {}, audio: {} };
}

function hardwareConfig(w: number, h: number): Pick<ConversionOptions, "copy" | "video" | "audio"> {
  return {
    video: {
      codec: "avc",
      bitrate: cutBitrate(w, h),
      hardwareAcceleration: "prefer-hardware",
      forceTranscode: true,
      allowRotationMetadata: false,
    },
    audio: {},
  };
}

function raceWithTimeout<T>(
  promise: Promise<T>,
  ms: number,
  onTimeout: () => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      onTimeout();
      reject(new Error("timeout"));
    }, ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

export async function quickCut(
  source: Blob,
  start: number,
  seconds: number,
  options?: {
    signal?: AbortSignal;
    onProgress?: (fraction: number) => void;
    timeLimitMs?: number;
  },
): Promise<{ blob: Blob; method: "copy" | "hardware" } | null> {
  const signal = options?.signal;
  const timeLimitMs = options?.timeLimitMs ?? 60000;

  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  let lastError: unknown = null;

  let facts: {
    container: "mp4" | "mov" | "other";
    videoCodec: string | null;
    audioCodec: string | null;
    hasAudio: boolean;
    rotation: number;
    hdr: boolean;
    width: number;
    height: number;
    duration: number;
  };

  try {
    const readFacts = async () => {
      const input = new Input({ source: new BlobSource(source), formats: ALL_FORMATS });
      const format = await input.getFormat();
      let container: "mp4" | "mov" | "other" = "other";
      if (format instanceof QuickTimeInputFormat) container = "mov";
      else if (format instanceof Mp4InputFormat) container = "mp4";

      const videoTrack = await input.getPrimaryVideoTrack();
      if (!videoTrack) return null;

      const audioTrack = await input.getPrimaryAudioTrack();
      const videoCodec = await videoTrack.getCodec();
      const audioCodec = audioTrack ? await audioTrack.getCodec() : null;
      const rotation = await videoTrack.getRotation();
      const hdr = await videoTrack.hasHighDynamicRange();
      const width = await videoTrack.getDisplayWidth();
      const height = await videoTrack.getDisplayHeight();
      const duration = await input.computeDuration();

      return { container, videoCodec, audioCodec, hasAudio: !!audioTrack, rotation, hdr, width, height, duration };
    };

    const factsResult = await raceWithTimeout(readFacts(), timeLimitMs, () => {});
    if (!factsResult) {
      console.warn("quickCut: no video track");
      return null;
    }
    facts = factsResult;
  } catch (e) {
    lastError = e;
    console.warn(`quickCut: ${(e as Error).message}`);
    return null;
  }

  if (start + seconds > facts.duration) {
    seconds = facts.duration - start;
  }

  const plan = planCut(facts);
  if (plan === "ffmpeg") return null;

  const methods: ("copy" | "hardware")[] = plan === "copy" ? ["copy", "hardware"] : ["hardware"];
  const filteredMethods = methods.filter(
    (m) => m !== "hardware" || typeof VideoEncoder !== "undefined",
  );

  for (const method of filteredMethods) {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    const running: { conversion?: Conversion } = {};
    let timedOut = false;
    let abortListener: (() => void) | null = null;

    try {
      const attempt = async (): Promise<{ blob: Blob; method: "copy" | "hardware" }> => {
        const input = new Input({ source: new BlobSource(source), formats: ALL_FORMATS });
        const target = new BufferTarget();
        const output = new Output({
          format: new Mp4OutputFormat({ fastStart: "in-memory" }),
          target,
        });

        const config =
          method === "copy"
            ? copyConfig()
            : hardwareConfig(facts.width, facts.height);

        const conversion = await Conversion.init({
          input,
          output,
          trim: { start, end: start + seconds },
          showWarnings: false,
          ...config,
        });
        running.conversion = conversion;

        if (timedOut) {
          await conversion.cancel().catch(() => {});
          throw new Error("timeout");
        }

        if (!conversion.isValid || conversion.discardedTracks.length > 0) {
          throw new Error("invalid conversion");
        }

        if (options?.onProgress) {
          conversion.onProgress = (p: number) => options.onProgress!(p);
        }

        await conversion.execute();

        const buffer = target.buffer;
        if (!buffer) throw new Error("null buffer");

        const checkInput = new Input({ source: new BufferSource(buffer), formats: ALL_FORMATS });
        const checkDuration = await checkInput.computeDuration();
        const checkVideo = await checkInput.getPrimaryVideoTrack();
        const checkAudio = await checkInput.getPrimaryAudioTrack();
        const checkWidth = checkVideo ? await checkVideo.getDisplayWidth() : 0;
        const checkHeight = checkVideo ? await checkVideo.getDisplayHeight() : 0;

        if (
          !cutLooksRight(
            { duration: checkDuration, width: checkWidth, height: checkHeight, hasAudio: !!checkAudio },
            { seconds, width: facts.width, height: facts.height, hasAudio: facts.hasAudio },
          )
        ) {
          throw new Error("output mismatch");
        }

        return { blob: new Blob([buffer], { type: "video/mp4" }), method };
      };

      const abortPromise = signal
        ? new Promise<never>((_, reject) => {
            abortListener = () => {
              timedOut = true; // so a conversion that is still being set up is cancelled as well
              running.conversion?.cancel().catch(() => {});
              reject(new DOMException("Aborted", "AbortError"));
            };
            signal.addEventListener("abort", abortListener);
          })
        : null;

      const racePromises: Promise<never | { blob: Blob; method: "copy" | "hardware" }>[] = [
        raceWithTimeout(attempt(), timeLimitMs, () => {
          timedOut = true;
          running.conversion?.cancel().catch(() => {});
        }),
      ];
      if (abortPromise) racePromises.push(abortPromise);

      const result = await Promise.race(racePromises);
      return result;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") throw e;
      lastError = e;
      console.warn(`quickCut: ${method} failed: ${(e as Error).message}`);
    } finally {
      if (signal && abortListener) {
        signal.removeEventListener("abort", abortListener);
      }
    }
  }

  console.warn(`quickCut: ${(lastError as Error)?.message ?? "all methods failed"}`);
  return null;
}

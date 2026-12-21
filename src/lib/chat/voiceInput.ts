import { create } from "zustand";
import { DEFAULT_WHISPER_MODEL, transcribeSamples } from "@/lib/speech/transcriber";

export const VOICE_SAMPLE_RATE = 16000;

export type VoiceStatus = "idle" | "listening" | "transcribing" | "error";

export const useVoiceDraft = create<{ spoken: boolean; setSpoken: (v: boolean) => void }>((set) => ({
  spoken: false,
  setSpoken: (spoken) => set({ spoken }),
}));

export function resampleMono(
  samples: Float32Array,
  fromRate: number,
  toRate: number = VOICE_SAMPLE_RATE,
): Float32Array {
  if (samples.length === 0 || fromRate <= 0 || toRate <= 0) {
    return new Float32Array(0);
  }
  if (fromRate === toRate) {
    return new Float32Array(samples);
  }
  const outLength = Math.max(1, Math.round((samples.length * toRate) / fromRate));
  const out = new Float32Array(outLength);
  const ratio = fromRate / toRate;
  for (let i = 0; i < outLength; i++) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = samples[idx];
    const s1 = samples[idx + 1] ?? s0;
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

export function cleanSpokenText(raw: string): string {
  return raw
    .replace(/(\[[^\]]*\]|\([^)]*\))/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function transcribeVoiceSamples(
  samples: Float32Array,
  opts?: {
    sampleRate?: number;
    signal?: AbortSignal;
    transcribe?: typeof transcribeSamples;
  },
): Promise<string> {
  const mono16k = resampleMono(samples, opts?.sampleRate ?? VOICE_SAMPLE_RATE, VOICE_SAMPLE_RATE);
  if (mono16k.length < VOICE_SAMPLE_RATE * 0.2) {
    return "";
  }
  const fn = opts?.transcribe ?? transcribeSamples;
  const res = await fn(mono16k, {
    model: DEFAULT_WHISPER_MODEL,
    language: "en",
    device: "auto",
    signal: opts?.signal,
  });
  return cleanSpokenText(res.text);
}

export async function decodeAudioBlobTo16k(blob: Blob): Promise<Float32Array> {
  const ctx = new AudioContext();
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    const mono = new Float32Array(buf.length);
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < buf.length; i++) {
        mono[i] += data[i];
      }
    }
    for (let i = 0; i < buf.length; i++) {
      mono[i] /= buf.numberOfChannels;
    }
    return resampleMono(mono, buf.sampleRate, VOICE_SAMPLE_RATE);
  } finally {
    ctx.close();
  }
}

export interface VoiceSource {
  start(): Promise<void>;
  stop(): Promise<Float32Array | Blob | null>;
  cancel(): void;
}

export function createBrowserMicSource(): VoiceSource {
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let stopped: Promise<void> | null = null;

  return {
    async start() {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks = [];
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunks.push(e.data);
        }
      };
      stopped = new Promise<void>((resolve) => {
        recorder!.onstop = () => resolve();
      });
      recorder.start();
    },
    async stop() {
      if (!recorder) {
        return null;
      }
      if (recorder.state !== "inactive") {
        recorder.stop();
      }
      await stopped;
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      if (chunks.length === 0) {
        return null;
      }
      return new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
    },
    cancel() {
      if (recorder && recorder.state !== "inactive") {
        recorder.stop();
      }
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    },
  };
}

export interface VoiceController {
  getStatus(): VoiceStatus;
  getError(): string | null;
  start(): Promise<boolean>;
  stopAndTranscribe(): Promise<string | null>;
  cancel(): void;
}

export function createVoiceController(opts?: {
  source?: VoiceSource;
  decode?: (blob: Blob) => Promise<Float32Array>;
  transcribe?: typeof transcribeSamples;
  onState?: (status: VoiceStatus, error: string | null) => void;
}): VoiceController {
  let status: VoiceStatus = "idle";
  let error: string | null = null;
  let abortController: AbortController | null = null;
  const source = opts?.source ?? createBrowserMicSource();

  const setStatus = (next: VoiceStatus, nextError: string | null) => {
    status = next;
    error = nextError;
    opts?.onState?.(status, error);
  };

  return {
    getStatus() {
      return status;
    },
    getError() {
      return error;
    },
    async start() {
      if (status === "listening" || status === "transcribing") {
        return false;
      }
      try {
        await source.start();
        setStatus("listening", null);
        return true;
      } catch (e) {
        const err = e as { name?: string; message?: string };
        if (err.name === "NotAllowedError" || (err.message ?? "").includes("denied")) {
          setStatus(
            "error",
            "Microphone permission was denied. Allow the microphone in System Settings to talk to the chat.",
          );
        } else {
          setStatus("error", "Could not start the microphone.");
        }
        return false;
      }
    },
    async stopAndTranscribe() {
      if (status !== "listening") {
        return null;
      }
      setStatus("transcribing", null);
      abortController = new AbortController();
      const signal = abortController.signal;
      try {
        const captured = await source.stop();
        if (!captured) {
          setStatus("idle", null);
          return null;
        }
        let samples: Float32Array;
        if (captured instanceof Blob) {
          const decode = opts?.decode ?? decodeAudioBlobTo16k;
          samples = await decode(captured);
        } else {
          samples = captured;
        }
        const text = await transcribeVoiceSamples(samples, {
          signal,
          transcribe: opts?.transcribe,
        });
        if (text === "") {
          setStatus("error", "I did not catch any words. Try again.");
          return null;
        }
        setStatus("idle", null);
        return text;
      } catch {
        if (signal.aborted) {
          setStatus("idle", null);
          return null;
        }
        setStatus("error", "Could not understand the audio. Try again.");
        return null;
      }
    },
    cancel() {
      if (abortController) {
        abortController.abort();
        abortController = null;
      }
      source.cancel();
      setStatus("idle", null);
    },
  };
}

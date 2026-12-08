import { Input, ALL_FORMATS, BlobSource, AudioBufferSink, VideoSampleSink } from "mediabunny";
import { SOUND_RATE, type ClipSound } from "./types";

function abortError(): Error {
  return new DOMException("Aborted", "AbortError");
}

function checkAbort(signal?: AbortSignal): void {
  if (signal?.aborted) throw signal.reason ?? abortError();
}

export async function readSound(
  id: string,
  file: File,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<ClipSound> {
  checkAbort(signal);
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error(`"${file.name}" has no sound.`);
    if (!(await track.canDecode())) {
      throw new Error(
        `This browser cannot read the sound in "${file.name}". Try Chrome or Edge on a computer.`,
      );
    }
    const duration = await input.computeDuration();
    const capacity = Math.max(1, Math.ceil(duration * SOUND_RATE));
    const samples = new Float32Array(capacity);
    const counts = new Int32Array(capacity);
    let peak = 0;
    let lastPct = -1;
    const sink = new AudioBufferSink(track);
    for await (const { buffer, timestamp } of sink.buffers()) {
      checkAbort(signal);
      const n = buffer.numberOfChannels;
      const len = buffer.length;
      const chans: Float32Array[] = [];
      for (let c = 0; c < n; c++) chans.push(buffer.getChannelData(c));
      for (let i = 0; i < len; i++) {
        let absMax = 0;
        for (let c = 0; c < n; c++) {
          const v = chans[c][i];
          const a = v < 0 ? -v : v;
          if (a > absMax) absMax = a;
        }
        if (absMax > peak) peak = absMax;
        const t = timestamp + i / buffer.sampleRate;
        if (t < 0) continue;
        const idx = Math.floor(t * SOUND_RATE);
        if (idx >= capacity) continue;
        let sum = 0;
        for (let c = 0; c < n; c++) sum += chans[c][i];
        samples[idx] += sum / n;
        counts[idx] += 1;
      }
      if (onProgress && duration > 0) {
        const frac = Math.min(1, (timestamp + len / buffer.sampleRate) / duration);
        const pct = Math.floor(frac * 100);
        if (pct > lastPct) {
          lastPct = pct;
          onProgress(frac);
        }
      }
    }
    for (let i = 0; i < capacity; i++) {
      if (counts[i] > 1) samples[i] /= counts[i];
    }
    if (onProgress) onProgress(1);
    return { id, duration: samples.length / SOUND_RATE, samples, peak };
  } finally {
    await input.dispose();
  }
}

export async function readThumb(
  file: File,
): Promise<{ duration: number; width: number; height: number; thumb: string | null }> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const duration = await input.computeDuration();
    const track = await input.getPrimaryVideoTrack();
    if (!track) return { duration, width: 0, height: 0, thumb: null };
    if (!(await track.canDecode())) return { duration, width: 0, height: 0, thumb: null };
    const width = await track.getDisplayWidth();
    const height = await track.getDisplayHeight();
    let thumb: string | null = null;
    try {
      const sink = new VideoSampleSink(track);
      const sample = await sink.getSample(duration * 0.25);
      if (sample) {
        try {
          const TW = 160;
          const TH = 90;
          const canvas = document.createElement("canvas");
          canvas.width = TW;
          canvas.height = TH;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.fillStyle = "#000";
            ctx.fillRect(0, 0, TW, TH);
            const scale = Math.min(TW / width, TH / height);
            const dw = width * scale;
            const dh = height * scale;
            sample.draw(ctx, (TW - dw) / 2, (TH - dh) / 2, dw, dh);
            thumb = canvas.toDataURL("image/jpeg", 0.8);
          }
        } finally {
          sample.close();
        }
      }
    } catch {
      thumb = null;
    }
    return { duration, width, height, thumb };
  } finally {
    await input.dispose();
  }
}

export function playPiece(
  file: File,
  start: number,
  seconds: number,
  onEnd: () => void,
): () => void {
  const ctx = new AudioContext();
  const from = Math.max(0, start);
  const to = start + seconds;
  const nodes: AudioBufferSourceNode[] = [];
  let ended = false;
  let closed = false;
  let stopped = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    onEnd();
    if (!closed) {
      closed = true;
      ctx.close().catch(() => {});
    }
  };
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  (async () => {
    try {
      const track = await input.getPrimaryAudioTrack();
      if (!track) {
        finish();
        return;
      }
      const sink = new AudioBufferSink(track);
      let lastNode: AudioBufferSourceNode | null = null;
      let base = 0;
      let first = true;
      for await (const { buffer, timestamp } of sink.buffers(from, to)) {
        if (stopped) break;
        if (first) {
          base = ctx.currentTime + 0.1;
          first = false;
        }
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(ctx.destination);
        const when = base + Math.max(0, timestamp - start);
        if (timestamp < start) {
          const offset = start - timestamp;
          src.start(when, offset);
        } else {
          src.start(when);
        }
        nodes.push(src);
        lastNode = src;
      }
      if (lastNode) {
        lastNode.onended = finish;
      } else {
        finish();
      }
    } catch {
      finish();
    } finally {
      await input.dispose();
    }
  })();
  return () => {
    if (stopped) return;
    stopped = true;
    for (const n of nodes) {
      try {
        n.stop();
      } catch {
        /* already stopped */
      }
    }
    if (!closed) {
      closed = true;
      ctx.close().catch(() => {});
    }
  };
}

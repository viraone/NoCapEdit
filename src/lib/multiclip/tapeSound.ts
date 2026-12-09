import { Input, ALL_FORMATS, BlobSource, AudioBufferSink } from "mediabunny";
import type { InputAudioTrack } from "mediabunny";
import type { Range } from "./shotRules";
import type { PcmChunk, MixSource } from "./tapeMix";
import { gatedLevelDb, gainDbFor, laughEnvelope, dbToGain } from "./tapeLevels";
import type { ShotList } from "./shotList";

export async function* chunkIterator(
  track: InputAudioTrack,
  from: number,
  to: number,
  signal?: AbortSignal,
): AsyncGenerator<PcmChunk> {
  const sink = new AudioBufferSink(track);
  for await (const { buffer, timestamp } of sink.buffers(from, to)) {
    if (signal?.aborted) throw new DOMException("Stopped", "AbortError");
    const channels: Float32Array[] = [];
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      channels.push(buffer.getChannelData(c).slice());
    }
    yield { channels, sampleRate: buffer.sampleRate, timestamp };
  }
}

export async function measureLevelDb(
  blob: Blob,
  offset: number,
  span: Range,
  signal?: AbortSignal,
): Promise<number | null> {
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) return null;
    const from = Math.max(0, span.start - offset);
    const to = Math.max(0, span.end - offset);
    const windows: number[] = [];
    let sum = 0;
    let count = 0;
    let rate = 0;
    for await (const chunk of chunkIterator(track, from, to, signal)) {
      rate = chunk.sampleRate;
      const n = chunk.channels.length;
      const len = chunk.channels[0].length;
      for (let i = 0; i < len; i++) {
        let mono = 0;
        for (let c = 0; c < n; c++) mono += chunk.channels[c][i];
        mono /= n;
        sum += mono * mono;
        count++;
        if (count >= Math.round(0.4 * chunk.sampleRate)) {
          windows.push(sum / count);
          sum = 0;
          count = 0;
        }
      }
    }
    if (count > 0 && (count >= Math.round(0.1 * rate) || windows.length === 0)) {
      windows.push(sum / count);
    }
    return gatedLevelDb(windows);
  } finally {
    await input.dispose();
  }
}

export const WORDS_TARGET_DB = -21;
export const CROWD_BELOW_DB = 6;
export const CROWD_FADE_SECONDS = 0.4;

export interface SoundSetup {
  sources: MixSource[];
  wordsGainDb: number | null;
  crowdGainDb: number | null;
  warnings: string[];
  close: () => void;
}

async function openSource(
  blob: Blob,
  offset: number,
  span: Range,
  gainDb: number,
  signal?: AbortSignal,
  envelope?: (t: number) => number,
): Promise<{ source: MixSource; input: Input } | null> {
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  const track = await input.getPrimaryAudioTrack();
  if (!track) {
    await input.dispose();
    return null;
  }
  return {
    source: {
      chunks: chunkIterator(track, Math.max(0, span.start - offset), Math.max(0, span.end - offset), signal),
      offset,
      gain: dbToGain(gainDb),
      ...(envelope ? { envelope } : {}),
    },
    input,
  };
}

export async function openSound(args: {
  list: ShotList;
  blobs: Record<string, Blob>;
  offsets: Record<string, number>;
  laughs: Range[];
  signal?: AbortSignal;
}): Promise<SoundSetup> {
  const { list, blobs, offsets, laughs, signal } = args;
  const span: Range = { start: list.start, end: list.end };
  const warnings: string[] = [];

  const emptySetup = (msg: string): SoundSetup => ({
    sources: [],
    wordsGainDb: null,
    crowdGainDb: null,
    warnings: [...warnings, msg],
    close: () => {},
  });

  if (!list.words || !blobs[list.words]) {
    return emptySetup("No usable sound for the words.");
  }

  const wordsBlob = blobs[list.words];
  const wordsOffset = offsets[list.words] ?? 0;
  const level = await measureLevelDb(wordsBlob, wordsOffset, span, signal);
  if (level === null) {
    return emptySetup("No usable sound for the words.");
  }

  const wordsGainDb = gainDbFor(level, WORDS_TARGET_DB);
  const wordsResult = await openSource(wordsBlob, wordsOffset, span, wordsGainDb, signal);
  if (!wordsResult) {
    return emptySetup("No usable sound for the words.");
  }

  const inputs: Input[] = [wordsResult.input];
  const sources: MixSource[] = [wordsResult.source];
  let crowdGainDb: number | null = null;

  if (list.mixLaughs && list.laughs && blobs[list.laughs]) {
    const laughsBlob = blobs[list.laughs];
    const laughsOffset = offsets[list.laughs] ?? 0;
    const laughsLevel = await measureLevelDb(laughsBlob, laughsOffset, span, signal);
    if (laughsLevel === null) {
      warnings.push("The crowd recording has no sound; the tape uses the voice recording only.");
    } else {
      const crowdGainDbVal = gainDbFor(laughsLevel, WORDS_TARGET_DB - CROWD_BELOW_DB);
      const envelope = laughEnvelope(laughs, CROWD_FADE_SECONDS);
      const crowdResult = await openSource(laughsBlob, laughsOffset, span, crowdGainDbVal, signal, envelope);
      if (!crowdResult) {
        warnings.push("The crowd recording has no sound; the tape uses the voice recording only.");
      } else {
        crowdGainDb = crowdGainDbVal;
        sources.push(crowdResult.source);
        inputs.push(crowdResult.input);
      }
    }
  }

  return {
    sources,
    wordsGainDb,
    crowdGainDb,
    warnings,
    close: () => {
      for (const input of inputs) {
        void input.dispose();
      }
    },
  };
}

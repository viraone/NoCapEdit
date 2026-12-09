import { softLimit } from "./tapeLevels";

export const OUT_RATE = 48000;
export const AAC_PRIMING = 2112;

export interface PcmChunk {
  channels: Float32Array[];
  sampleRate: number;
  timestamp: number;
}

export interface MixSource {
  chunks: AsyncIterator<PcmChunk>;
  offset: number;
  gain: number;
  envelope?: (masterTime: number) => number;
}

interface CurrentChunk {
  chunk: PcmChunk;
  start: number;
  end: number;
}

export class BlockMixer {
  private sources: MixSource[];
  private startMaster: number;
  private blockIndex: number;
  private currents: (CurrentChunk | null)[];
  private exhausted: boolean[];

  constructor(sources: MixSource[], startMaster: number) {
    this.sources = sources;
    this.startMaster = startMaster;
    this.blockIndex = 0;
    this.currents = sources.map(() => null);
    this.exhausted = sources.map(() => false);
  }

  async nextBlock(): Promise<Float32Array> {
    const b = this.blockIndex;
    this.blockIndex++;
    const out = new Float32Array(OUT_RATE);

    for (let i = 0; i < this.sources.length; i++) {
      const source = this.sources[i];
      const blockStart =
        Math.round((this.startMaster + b - source.offset) * OUT_RATE) +
        AAC_PRIMING;
      const blockEnd = blockStart + OUT_RATE;
      let env = -1;

      while (true) {
        if (this.currents[i] === null) {
          if (this.exhausted[i]) break;
          const next = await source.chunks.next();
          if (next.done) {
            this.exhausted[i] = true;
            break;
          }
          const chunk = next.value;
          const start = Math.round(chunk.timestamp * OUT_RATE);
          const chunkLength = chunk.channels[0].length;
          const end =
            start + Math.round((chunkLength * OUT_RATE) / chunk.sampleRate);
          this.currents[i] = { chunk, start, end };
        }

        const current = this.currents[i]!;

        if (current.end <= blockStart) {
          this.currents[i] = null;
          continue;
        }

        if (current.start >= blockEnd) {
          break;
        }

        const lo = Math.max(blockStart, current.start);
        const hi = Math.min(blockEnd, current.end);
        const step = current.chunk.sampleRate / OUT_RATE;
        const len = current.chunk.channels[0].length;
        const numChannels = current.chunk.channels.length;

        for (let s = lo; s < hi; s++) {
          const srcIndex = Math.min(
            len - 1,
            Math.max(0, Math.round((s - current.start) * step))
          );
          let sample = 0;
          for (let c = 0; c < numChannels; c++) {
            sample += current.chunk.channels[c][srcIndex];
          }
          sample /= numChannels;
          const i = s - blockStart;
          if (source.envelope) {
            if (env < 0 || i % 48 === 0) {
              env = source.envelope(this.startMaster + b + i / OUT_RATE);
            }
            out[i] += sample * source.gain * env;
          } else {
            out[i] += sample * source.gain;
          }
        }

        if (current.end <= blockEnd) {
          this.currents[i] = null;
          continue;
        } else {
          break;
        }
      }
    }

    for (let i = 0; i < out.length; i++) {
      out[i] = softLimit(out[i]);
    }

    return out;
  }
}

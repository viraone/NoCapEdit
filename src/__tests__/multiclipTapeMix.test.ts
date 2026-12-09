import { describe, it, expect } from "vitest";
import { BlockMixer, OUT_RATE, AAC_PRIMING, type PcmChunk, type MixSource } from "@/lib/multiclip/tapeMix";
import { softLimit } from "@/lib/multiclip/tapeLevels";

function src(chunks: PcmChunk[], offset = 0, gain = 1): MixSource {
  return {
    chunks: (async function* () {
      for (const c of chunks) yield c;
    })(),
    offset,
    gain,
  };
}

function ones(seconds: number, timestamp: number, rate = 48000): PcmChunk {
  const length = Math.round(seconds * rate);
  const channel = new Float32Array(length).fill(1.0);
  return { channels: [channel], sampleRate: rate, timestamp };
}

describe("BlockMixer", () => {
  it("mixes a single source with gain", async () => {
    const mixer = new BlockMixer([src([ones(3, 0)], 0, 0.5)], 0);
    const block0 = await mixer.nextBlock();
    expect(block0[0]).toBeCloseTo(0.5);
    expect(block0[Math.floor(OUT_RATE / 2)]).toBeCloseTo(0.5);
    expect(block0[OUT_RATE - 1]).toBeCloseTo(0.5);

    const block1 = await mixer.nextBlock();
    expect(block1[0]).toBeCloseTo(0.5);
    expect(block1[Math.floor(OUT_RATE / 2)]).toBeCloseTo(0.5);
    expect(block1[OUT_RATE - 1]).toBeCloseTo(0.5);
  });

  it("handles AAC priming offset", async () => {
    const mixer = new BlockMixer([src([ones(2, 0)], 0, 1)], 0);
    const block0 = await mixer.nextBlock();
    for (let i = 0; i < OUT_RATE; i++) {
      expect(block0[i]).toBeCloseTo(softLimit(1));
    }

    const block1 = await mixer.nextBlock();
    expect(block1[0]).toBeCloseTo(softLimit(1));
    for (let i = OUT_RATE - AAC_PRIMING; i < OUT_RATE; i++) {
      expect(block1[i]).toBe(0);
    }
  });

  it("handles offset delay", async () => {
    const mixer = new BlockMixer([src([ones(2, 0)], 10, 1)], 0);
    for (let b = 0; b < 9; b++) {
      const block = await mixer.nextBlock();
      for (let i = 0; i < OUT_RATE; i++) {
        expect(block[i]).toBe(0);
      }
    }
    const block9 = await mixer.nextBlock();
    for (let i = 0; i < OUT_RATE - AAC_PRIMING; i++) {
      expect(block9[i]).toBe(0);
    }
    for (let i = OUT_RATE - AAC_PRIMING; i < OUT_RATE; i++) {
      expect(block9[i]).toBeCloseTo(softLimit(1));
    }
    const block10 = await mixer.nextBlock();
    for (let i = 0; i < OUT_RATE; i++) {
      expect(block10[i]).toBeCloseTo(softLimit(1));
    }
  });

  it("sums two sources", async () => {
    const chunkA: PcmChunk = {
      channels: [new Float32Array(OUT_RATE * 2).fill(0.2)],
      sampleRate: 48000,
      timestamp: 0,
    };
    const chunkB: PcmChunk = {
      channels: [new Float32Array(OUT_RATE * 2).fill(0.3)],
      sampleRate: 48000,
      timestamp: 0,
    };
    const mixer = new BlockMixer([src([chunkA], 0, 1), src([chunkB], 0, 1)], 0);
    const block = await mixer.nextBlock();
    expect(block[100]).toBeCloseTo(0.5);
  });

  it("averages stereo channels", async () => {
    const ch0 = new Float32Array(OUT_RATE).fill(1.0);
    const ch1 = new Float32Array(OUT_RATE).fill(0.0);
    const chunk: PcmChunk = { channels: [ch0, ch1], sampleRate: 48000, timestamp: 0 };
    const mixer = new BlockMixer([src([chunk], 0, 1)], 0);
    const block = await mixer.nextBlock();
    expect(block[100]).toBeCloseTo(0.5);
  });

  it("resamples 24kHz input", async () => {
    const chunk = ones(2, 0, 24000);
    const mixer = new BlockMixer([src([chunk], 0, 1)], 0);
    const block = await mixer.nextBlock();
    expect(block[100]).toBeCloseTo(softLimit(1));
  });

  it("handles gaps between chunks", async () => {
    const chunkA: PcmChunk = {
      channels: [new Float32Array(48000).fill(0.5)],
      sampleRate: 48000,
      timestamp: 0,
    };
    const chunkB: PcmChunk = {
      channels: [new Float32Array(48000).fill(0.5)],
      sampleRate: 48000,
      timestamp: 2,
    };
    const mixer = new BlockMixer([src([chunkA, chunkB], 0, 1)], 0);
    await mixer.nextBlock(); // block 0
    const block1 = await mixer.nextBlock();
    expect(block1[100]).toBe(0);
    expect(block1[47000]).toBeCloseTo(0.5);
  });

  it("handles source with no chunks", async () => {
    const mixer = new BlockMixer([src([], 0, 1)], 0);
    const block = await mixer.nextBlock();
    expect(block.length).toBe(OUT_RATE);
    for (let i = 0; i < OUT_RATE; i++) {
      expect(block[i]).toBe(0);
    }
  });

  it("applies constant envelope", async () => {
    const source: MixSource = {
      chunks: (async function* () {
        yield ones(3, 0);
      })(),
      offset: 0,
      gain: 1,
      envelope: () => 0.5,
    };
    const mixer = new BlockMixer([source], 0);
    const block0 = await mixer.nextBlock();
    expect(block0[100]).toBeCloseTo(softLimit(0.5));
  });

  it("applies time-varying envelope with 48-sample step", async () => {
    const source: MixSource = {
      chunks: (async function* () {
        yield ones(2, 0);
      })(),
      offset: 0,
      gain: 1,
      envelope: (t) => (t < 0.5 ? 0 : 1),
    };
    const mixer = new BlockMixer([source], 0);
    const block0 = await mixer.nextBlock();
    expect(block0[100]).toBe(0);
    expect(block0[23999]).toBe(0);
    expect(block0[24000]).toBeCloseTo(softLimit(1));
    expect(block0[30000]).toBeCloseTo(softLimit(1));
  });

  it("mutes source with zero envelope", async () => {
    const chunkA: PcmChunk = {
      channels: [new Float32Array(OUT_RATE * 2).fill(0.2)],
      sampleRate: 48000,
      timestamp: 0,
    };
    const chunkB: PcmChunk = {
      channels: [new Float32Array(OUT_RATE * 2).fill(0.3)],
      sampleRate: 48000,
      timestamp: 0,
    };
    const sourceA: MixSource = {
      chunks: (async function* () {
        yield chunkA;
      })(),
      offset: 0,
      gain: 1,
    };
    const sourceB: MixSource = {
      chunks: (async function* () {
        yield chunkB;
      })(),
      offset: 0,
      gain: 1,
      envelope: () => 0,
    };
    const mixer = new BlockMixer([sourceA, sourceB], 0);
    const block = await mixer.nextBlock();
    expect(block[100]).toBeCloseTo(0.2);
  });

  it("muted source still consumes chunks", async () => {
    const source: MixSource = {
      chunks: (async function* () {
        yield ones(3, 0);
      })(),
      offset: 0,
      gain: 1,
      envelope: () => 0,
    };
    const mixer = new BlockMixer([source], 0);
    await mixer.nextBlock();
    await mixer.nextBlock();
    const block2 = await mixer.nextBlock();
    for (let i = 0; i < OUT_RATE; i++) {
      expect(block2[i]).toBe(0);
    }
  });
});

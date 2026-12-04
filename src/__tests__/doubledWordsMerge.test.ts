import { describe, expect, it } from "vitest";
import { dropReplayedWords } from "@/lib/speech/doubledWords";
// @ts-expect-error - internal module path, no type declarations
import { WhisperTokenizer } from "../../node_modules/@huggingface/transformers/src/models/whisper/tokenization_whisper.js";

const BEGIN = 50000;
const vocab: string[] = [];

function id(word: string): number {
  const idx = vocab.indexOf(word);
  if (idx >= 0) return idx;
  vocab.push(word);
  return vocab.length - 1;
}

function makeTok() {
  const tok = Object.create(WhisperTokenizer.prototype);
  Object.defineProperties(tok, {
    timestamp_begin: { value: BEGIN },
    all_special_ids: { value: [] },
    decode: {
      value: (ids: number[]) => ids.map((i) => " " + vocab[i]).join(""),
    },
    collateWordTimestamps: {
      value: (ids: number[], ts: number[][]) =>
        ids.map((i, k) => ({ text: " " + vocab[i], timestamp: ts[k] })),
    },
  });
  return tok;
}

type Segment = [number, number, Array<[string, number]>];

function buildWindow(
  segments: Segment[],
  windowLength: number,
  leftStride: number,
  rightStride: number,
) {
  const tokens: number[] = [];
  const token_timestamps: number[] = [];
  for (const [start, end, words] of segments) {
    tokens.push(BEGIN + Math.round(start / 0.02));
    token_timestamps.push(start);
    for (const [word, at] of words) {
      tokens.push(id(word));
      token_timestamps.push(at);
    }
    tokens.push(BEGIN + Math.round(end / 0.02));
    token_timestamps.push(end);
  }
  return {
    tokens,
    token_timestamps,
    stride: [windowLength, leftStride, rightStride] as [number, number, number],
  };
}

interface Word {
  text: string;
  start: number;
  end: number;
}

function decode(tok: unknown, first: unknown, second: unknown): Word[] {
  const [, out] = (tok as { _decode_asr: (a: unknown[], b: unknown) => [unknown, { chunks: { text: string; timestamp: [number, number] }[] }] })._decode_asr([first, second], {
    return_timestamps: "word",
    time_precision: 0.02,
    force_full_sequences: false,
  });
  return out.chunks.map((c) => ({
    text: c.text.trim(),
    start: c.timestamp[0],
    end: c.timestamp[1],
  }));
}

describe("doubledWordsMerge", () => {
  // If the first expectation (the library duplicating) starts failing after a
  // library upgrade, the upgrade fixed the merge.
  it("library duplicates the replayed window when B=5.2 and dropReplayedWords removes it", () => {
    const tok = makeTok();
    const first = buildWindow(
      [
        [0, 4, [["start", 0.2]]],
        [5, 24, [["saved", 5], ["money.", 6]]],
        [25.3, 30, [["I", 25.3], ["went", 25.5], ["to", 26], ["Nashville.", 27]]],
      ],
      30,
      0,
      5,
    );
    const second = buildWindow(
      [
        [0, 5.2, [["money.", 1], ["Like", 4]]],
        [5.3, 10, [["I", 5.3], ["went", 5.5], ["to", 6], ["Nashville.", 7]]],
        [11, 13, [["Free.", 11]]],
      ],
      30,
      5,
      0,
    );
    const raw = decode(tok, first, second);
    const iCount = raw.filter((w) => w.text === "I").length;
    expect(iCount).toBe(2);
    const cleaned = dropReplayedWords(raw);
    expect(cleaned.map((w) => w.text)).toEqual([
      "start",
      "saved",
      "money.",
      "I",
      "went",
      "to",
      "Nashville.",
      "Free.",
    ]);
  });

  it("library does not duplicate when B=4.9 and dropReplayedWords changes nothing", () => {
    const tok = makeTok();
    const first = buildWindow(
      [
        [0, 4, [["start", 0.2]]],
        [5, 24, [["saved", 5], ["money.", 6]]],
        [25.3, 30, [["I", 25.3], ["went", 25.5], ["to", 26], ["Nashville.", 27]]],
      ],
      30,
      0,
      5,
    );
    const second = buildWindow(
      [
        [0, 4.9, [["money.", 1], ["Like", 4]]],
        [5.3, 10, [["I", 5.3], ["went", 5.5], ["to", 6], ["Nashville.", 7]]],
        [11, 13, [["Free.", 11]]],
      ],
      30,
      5,
      0,
    );
    const raw = decode(tok, first, second);
    const cleaned = dropReplayedWords(raw);
    expect(cleaned.map((w) => w.text)).toEqual([
      "start",
      "saved",
      "money.",
      "I",
      "went",
      "to",
      "Nashville.",
      "Free.",
    ]);
    expect(cleaned).toEqual(raw);
  });
});

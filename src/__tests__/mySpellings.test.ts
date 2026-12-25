import { describe, expect, it } from "vitest";
import {
  EMPTY_SPELLINGS,
  MAX_SPELLINGS,
  applyMySpellings,
  parseSpellings,
  withSpelling,
  withoutSpelling,
  type MySpellings,
} from "@/lib/captions/mySpellings";
import { applyGeneratedCaptions, type GeneratedCaptions } from "@/lib/speech/generateCaptions";
import { createProject, type CaptionCue } from "@/lib/models/project";

const cue = (id: string, start: number, end: number, text = id): CaptionCue => ({ id, start, end, text });
const generated = (cues: CaptionCue[], extra: Partial<GeneratedCaptions> = {}): GeneratedCaptions => ({
  cues,
  wordCount: cues.length * 2,
  device: "wasm",
  speakerCount: 0,
  hasSpeakers: false,
  diarizationNote: "",
  ...extra,
});

describe("parseSpellings", () => {
  it("returns an empty list for null", () => {
    expect(parseSpellings(null)).toEqual({ list: [], clock: false });
  });

  it("returns an empty list for invalid json", () => {
    expect(parseSpellings("not json")).toEqual({ list: [], clock: false });
  });

  it("keeps valid entries and drops bad ones", () => {
    const raw = '{"list":[{"from":" purified air ","to":"Purrified Air"},{"from":"","to":"x"},5],"clock":true}';
    expect(parseSpellings(raw)).toEqual({
      list: [{ from: "purified air", to: "Purrified Air" }],
      clock: true,
    });
  });

  it("returns an empty list when list is not an array", () => {
    expect(parseSpellings('{"list":"oops","clock":"yes"}')).toEqual({ list: [], clock: false });
  });

  it("cuts more than MAX_SPELLINGS entries", () => {
    const entries = [];
    for (let i = 0; i < MAX_SPELLINGS + 5; i++) {
      entries.push({ from: "a" + i, to: "b" + i });
    }
    const raw = JSON.stringify({ list: entries, clock: false });
    const parsed = parseSpellings(raw);
    expect(parsed.list.length).toBe(MAX_SPELLINGS);
  });
});

describe("withSpelling", () => {
  it("adds a cleaned entry without mutating the input", () => {
    const result = withSpelling(EMPTY_SPELLINGS, "  purified   air ", "Purrified Air");
    expect(result).toEqual({
      value: { list: [{ from: "purified air", to: "Purrified Air" }], clock: false },
    });
    expect(EMPTY_SPELLINGS.list.length).toBe(0);
  });

  it("replaces an entry with the same from ignoring capitals", () => {
    const start: MySpellings = {
      list: [
        { from: "purified air", to: "Purified Air" },
        { from: "nocap", to: "NoCap" },
      ],
      clock: true,
    };
    const result = withSpelling(start, "Purified Air", "Purrified Air");
    expect(result).toEqual({
      value: {
        list: [
          { from: "Purified Air", to: "Purrified Air" },
          { from: "nocap", to: "NoCap" },
        ],
        clock: true,
      },
    });
  });

  it("allows a change of capitals only", () => {
    const result = withSpelling(EMPTY_SPELLINGS, "nocap", "NoCap");
    expect(result).toHaveProperty("value");
  });

  it("rejects when both sides are the same", () => {
    expect(withSpelling(EMPTY_SPELLINGS, "air", "air")).toEqual({
      error: "Both sides are the same.",
    });
  });

  it("rejects an empty from", () => {
    expect(withSpelling(EMPTY_SPELLINGS, "", "x")).toEqual({
      error: "Type the word the way the captions write it.",
    });
  });

  it("rejects an empty to", () => {
    expect(withSpelling(EMPTY_SPELLINGS, "x", "  ")).toEqual({
      error: "Type how it should be spelled.",
    });
  });

  it("rejects a side that is too long", () => {
    const long = "a".repeat(61);
    expect(withSpelling(EMPTY_SPELLINGS, long, "x")).toEqual({
      error: "That is too long. Keep each side under 60 letters.",
    });
  });

  it("refuses a new word when the list is full but lets an existing from be replaced", () => {
    const full: MySpellings = {
      list: Array.from({ length: MAX_SPELLINGS }, (_, i) => ({ from: "a" + i, to: "b" + i })),
      clock: false,
    };
    expect(withSpelling(full, "new", "x")).toEqual({
      error: "The list is full. Remove one first.",
    });
    const replaced = withSpelling(full, "a0", "changed");
    expect(replaced).toHaveProperty("value");
  });
});

describe("withoutSpelling", () => {
  it("removes ignoring capitals", () => {
    const value: MySpellings = {
      list: [{ from: "purified air", to: "Purrified Air" }],
      clock: true,
    };
    expect(withoutSpelling(value, "PURIFIED AIR")).toEqual({ list: [], clock: true });
  });

  it("leaves the list as it was for an unknown word", () => {
    const value: MySpellings = {
      list: [{ from: "purified air", to: "Purrified Air" }],
      clock: true,
    };
    expect(withoutSpelling(value, "unknown")).toEqual(value);
  });
});

describe("applyMySpellings", () => {
  it("applies the spelling and the clock when on", () => {
    const cues = [cue("a", 0, 1, "purified air at 1 .47")];
    const result = applyMySpellings(cues, {
      list: [{ from: "purified air", to: "Purrified Air" }],
      clock: true,
    });
    expect(result.cues[0].text).toBe("Purrified Air at 1:47");
    expect(result.changed).toBe(2);
  });

  it("leaves the time when the clock is off", () => {
    const cues = [cue("a", 0, 1, "purified air at 1 .47")];
    const result = applyMySpellings(cues, {
      list: [{ from: "purified air", to: "Purrified Air" }],
      clock: false,
    });
    expect(result.cues[0].text).toBe("Purrified Air at 1 .47");
    expect(result.changed).toBe(1);
  });

  it("returns the same array when there is nothing to do", () => {
    const cues = [cue("a", 0, 1, "hello")];
    const result = applyMySpellings(cues, { list: [], clock: false });
    expect(result.cues).toBe(cues);
    expect(result.changed).toBe(0);
  });

  it("keeps the user's capitals exactly", () => {
    const cues = [cue("a", 0, 1, "My Iphone")];
    const result = applyMySpellings(cues, {
      list: [{ from: "iphone", to: "iPhone" }],
      clock: false,
    });
    expect(result.cues[0].text).toBe("My iPhone");
  });
});

describe("applyGeneratedCaptions with spellings", () => {
  it("applies the spellings to the generated cues", () => {
    const p = createProject({ name: "t" });
    const g = generated([
      cue("g1", 0, 1, "the purified"),
      cue("g2", 1, 2, "air filter at 1 .57"),
    ]);
    applyGeneratedCaptions(p, [], g, "en", false, undefined, {
      list: [{ from: "purified", to: "Purrified Air" }],
      clock: true,
    });
    expect(p.cues.map((c) => c.text)).toEqual(["the Purrified", "Air filter at 1:57"]);
  });

  it("writes the cues as they are with no spellings argument", () => {
    const p = createProject({ name: "t" });
    const g = generated([
      cue("g1", 0, 1, "the purified"),
      cue("g2", 1, 2, "air filter at 1 .57"),
    ]);
    applyGeneratedCaptions(p, [], g, "en", false);
    expect(p.cues.map((c) => c.text)).toEqual(["the purified", "air filter at 1 .57"]);
  });
});

// @vitest-environment node
import { describe, it, expect } from "vitest";
import { measureHook, HookInput } from "@/lib/coach/hookMeasures";

describe("measureHook", () => {
  it("stillSeconds with 4s still then moving piece -> 4", () => {
    const input: HookInput = {
      duration: 10,
      pieces: [{ start: 0, end: 4, still: true }, { start: 4, end: 10, still: false }],
      texts: [],
      cues: [],
      loudness: null,
      step: 0.5,
      laughs: null,
      faces: null,
    };
    const result = measureHook(input);
    expect(result.stillSeconds).toBe(4);
  });

  it("stillSeconds 0 when first piece moves", () => {
    const input: HookInput = {
      duration: 10,
      pieces: [{ start: 0, end: 4, still: false }, { start: 4, end: 10, still: true }],
      texts: [],
      cues: [],
      loudness: null,
      step: 0.5,
      laughs: null,
      faces: null,
    };
    const result = measureHook(input);
    expect(result.stillSeconds).toBe(0);
  });

  it("firstWordAt/firstTextAt/openingText", () => {
    const input: HookInput = {
      duration: 10,
      pieces: [],
      texts: [
        { start: 1, end: 2, text: "Hello" },
        { start: 2, end: 3, text: "World" },
        { start: 4, end: 5, text: "Late" },
      ],
      cues: [{ start: 0.5, end: 1.5, text: "Hi" }],
      loudness: null,
      step: 0.5,
      laughs: null,
      faces: null,
    };
    const result = measureHook(input);
    expect(result.firstWordAt).toBe(0.5);
    expect(result.firstTextAt).toBe(0.5);
    expect(result.openingText).toBe("Hello / World");
  });

  it("loudness [0.2,0.2,0.2,0.2,0.2,0.2,0.8,0.8,0.8,0.8,0.8,0.8] with step 0.5 -> 40", () => {
    const input: HookInput = {
      duration: 6,
      pieces: [],
      texts: [],
      cues: [],
      loudness: [0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8],
      step: 0.5,
      laughs: null,
      faces: null,
    };
    const result = measureHook(input);
    expect(result.openingLoudness).toBe(40);
  });

  it("faces null -> facesChecked false, firstFaceAt null", () => {
    const input: HookInput = {
      duration: 10,
      pieces: [],
      texts: [],
      cues: [],
      loudness: null,
      step: 0.5,
      laughs: null,
      faces: null,
    };
    const result = measureHook(input);
    expect(result.facesChecked).toBe(false);
    expect(result.firstFaceAt).toBeNull();
  });

  it("faces with small at 0 and close at 5.5", () => {
    const input: HookInput = {
      duration: 10,
      pieces: [],
      texts: [],
      cues: [],
      loudness: null,
      step: 0.5,
      laughs: null,
      faces: [
        { time: 0, face: "small" },
        { time: 5.5, face: "close" },
      ],
    };
    const result = measureHook(input);
    expect(result.facesChecked).toBe(true);
    expect(result.firstSmallFaceAt).toBe(0);
    expect(result.firstFaceAt).toBe(5.5);
  });
});

import { describe, expect, it } from "vitest";
import { measureHook, type HookInput } from "@/lib/coach/hookMeasures";

function makeInput(overrides: Partial<HookInput> = {}): HookInput {
  return {
    duration: 10,
    pieces: [],
    texts: [],
    cues: [],
    loudness: null,
    step: 0.5,
    laughs: null,
    faces: null,
    ...overrides,
  };
}

describe("measureHook openingSpeech and firstOverlayAt", () => {
  it("joins cues starting before 6s in time order", () => {
    const input = makeInput({
      cues: [
        { start: 0.5, end: 1.5, text: "I went on a date" },
        { start: 2, end: 3, text: "today." },
        { start: 7, end: 8, text: "late" },
      ],
    });
    const m = measureHook(input);
    expect(m.openingSpeech).toBe("I went on a date today.");
  });

  it("returns empty openingSpeech when no cues", () => {
    const input = makeInput({ cues: [] });
    const m = measureHook(input);
    expect(m.openingSpeech).toBe("");
  });

  it("firstOverlayAt uses only non-blank texts, not cues", () => {
    const input = makeInput({
      texts: [
        { start: 1.2, end: 3, text: "Beyonce" },
        { start: 0.4, end: 1, text: "  " },
      ],
      cues: [{ start: 0.1, end: 0.5, text: "hi" }],
    });
    const m = measureHook(input);
    expect(m.firstOverlayAt).toBe(1.2);
    expect(m.firstTextAt).toBe(0.1);
  });

  it("firstOverlayAt is null when no texts", () => {
    const input = makeInput({ texts: [] });
    const m = measureHook(input);
    expect(m.firstOverlayAt).toBeNull();
  });
});

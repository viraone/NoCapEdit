import { describe, expect, it } from "vitest";
import { fixKindFor, quietStartCut, titleSuggestion } from "@/lib/coach/fixPlans";
import { measureHook, type HookInput, type HookMeasures } from "@/lib/coach/hookMeasures";

function makeMeasures(overrides: Partial<HookMeasures> = {}): HookMeasures {
  return {
    stillSeconds: 0,
    cutsInFirst3: 0,
    hasCaptions: true,
    firstWordAt: 0.4,
    firstTextAt: 0.2,
    openingText: "",
    laughsChecked: false,
    firstLaughAt: null,
    facesChecked: true,
    firstFaceAt: 0.5,
    firstSmallFaceAt: null,
    openingLoudness: 100,
    openingSpeech: "",
    firstOverlayAt: null,
    firstLoudAt: null,
    ...overrides,
  };
}

describe("fixKindFor", () => {
  it("maps face to face", () => {
    expect(fixKindFor("face")).toBe("face");
  });
  it("maps captions to captions", () => {
    expect(fixKindFor("captions")).toBe("captions");
  });
  it("maps words to title", () => {
    expect(fixKindFor("words")).toBe("title");
  });
  it("maps sound to quiet", () => {
    expect(fixKindFor("sound")).toBe("quiet");
  });
});

describe("quietStartCut", () => {
  it("returns rounded firstLoudAt when quiet lead-in exists", () => {
    const m = makeMeasures({ openingLoudness: 20, firstLoudAt: 1.24 });
    expect(quietStartCut(m)).toBe(1.2);
  });
  it("returns null when t < 0.2", () => {
    const m = makeMeasures({ openingLoudness: 20, firstLoudAt: 0.1 });
    expect(quietStartCut(m)).toBeNull();
  });
  it("returns null when t > 5", () => {
    const m = makeMeasures({ openingLoudness: 20, firstLoudAt: 6 });
    expect(quietStartCut(m)).toBeNull();
  });
  it("returns null when openingLoudness is not bad", () => {
    const m = makeMeasures({ openingLoudness: 80, firstLoudAt: 1.24 });
    expect(quietStartCut(m)).toBeNull();
  });
  it("returns null when openingLoudness is null", () => {
    const m = makeMeasures({ openingLoudness: null, firstLoudAt: 1.24 });
    expect(quietStartCut(m)).toBeNull();
  });
  it("returns null when firstLoudAt is null", () => {
    const m = makeMeasures({ openingLoudness: 20, firstLoudAt: null });
    expect(quietStartCut(m)).toBeNull();
  });
});

describe("titleSuggestion", () => {
  it("strips trailing punctuation", () => {
    const m = makeMeasures({ openingSpeech: "I went on a date today. It was bad." });
    expect(titleSuggestion(m)).toBe("I went on a date today");
  });
  it("keeps at most 8 words", () => {
    const m = makeMeasures({ openingSpeech: "One two three four five six seven eight nine ten eleven twelve." });
    expect(titleSuggestion(m)).toBe("One two three four five six seven eight");
  });
  it("returns empty string for empty speech", () => {
    const m = makeMeasures({ openingSpeech: "" });
    expect(titleSuggestion(m)).toBe("");
  });
  it("strips question mark", () => {
    const m = makeMeasures({ openingSpeech: "Is that your wife? She told me." });
    expect(titleSuggestion(m)).toBe("Is that your wife");
  });
});

describe("measureHook firstLoudAt", () => {
  it("finds first loud bin", () => {
    const input: HookInput = {
      duration: 10,
      pieces: [],
      texts: [],
      cues: [],
      loudness: [0, 0, 0, 10, 10, 10],
      step: 0.5,
      laughs: null,
      faces: null,
    };
    const m = measureHook(input);
    expect(m.firstLoudAt).toBe(1.5);
  });
  it("returns 0 when first bin is loud", () => {
    const input: HookInput = {
      duration: 10,
      pieces: [],
      texts: [],
      cues: [],
      loudness: [10, 10],
      step: 0.5,
      laughs: null,
      faces: null,
    };
    const m = measureHook(input);
    expect(m.firstLoudAt).toBe(0);
  });
  it("returns null when loudness is null", () => {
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
    const m = measureHook(input);
    expect(m.firstLoudAt).toBeNull();
  });
  it("returns null when all bins are zero", () => {
    const input: HookInput = {
      duration: 10,
      pieces: [],
      texts: [],
      cues: [],
      loudness: [0, 0],
      step: 0.5,
      laughs: null,
      faces: null,
    };
    const m = measureHook(input);
    expect(m.firstLoudAt).toBeNull();
  });
});

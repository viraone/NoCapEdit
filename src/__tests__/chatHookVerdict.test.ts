// @vitest-environment node
import { describe, it, expect } from "vitest";
import { hookVerdict, measureLines } from "@/lib/coach/hookVerdict";
import type { HookMeasures } from "@/lib/coach/hookMeasures";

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
    faceSize: { kind: "big", at: 0.5, size: 0.3, face: null },
    openingLoudness: 100,
    openingSpeech: "",
    firstOverlayAt: null,
    firstLoudAt: null,
    ...overrides,
  };
}

describe("hookVerdict", () => {
  it("returns weak for a weak case", () => {
    const m = makeMeasures({
      stillSeconds: 4,
      firstWordAt: 5.5,
      firstFaceAt: 5.5,
      firstTextAt: null,
      hasCaptions: true,
      facesChecked: true,
      openingLoudness: null,
      laughsChecked: false,
      faceSize: { kind: "none", at: 0, size: 0, face: null },
    });
    const v = hookVerdict(m);
    expect(v.level).toBe("weak");
    expect(v.bad).toContain("No face found in the first second");
    expect(v.bad).toContain("The first spoken words come at 5.5 s");
    expect(v.bad).toContain("Nothing to read in the first 3 s");
    expect(v.bad).toContain("It opens on a still picture for 4.0 s");
  });

  it("returns strong for a strong case", () => {
    const m = makeMeasures({
      stillSeconds: 0,
      firstWordAt: 0.4,
      firstTextAt: 0.2,
      firstFaceAt: 0.5,
      hasCaptions: true,
      facesChecked: true,
      openingLoudness: 100,
      laughsChecked: true,
      firstLaughAt: 4.2,
    });
    const v = hookVerdict(m);
    expect(v.level).toBe("strong");
    expect(v.bad.length).toBe(0);
    expect(v.good.length).toBeGreaterThanOrEqual(2);
  });

  it("facesChecked false adds no face string", () => {
    const m = makeMeasures({
      facesChecked: false,
      firstFaceAt: null,
      stillSeconds: 0,
      firstWordAt: 0.4,
      firstTextAt: 0.2,
      hasCaptions: true,
      openingLoudness: 100,
      laughsChecked: false,
      faceSize: null,
    });
    const v = hookVerdict(m);
    const faceStrings = [...v.good, ...v.bad].filter(s => s.includes("face"));
    expect(faceStrings.length).toBe(0);
  });
});

describe("measureLines", () => {
  it("returns correct labels and values for the weak case", () => {
    const m = makeMeasures({
      stillSeconds: 4,
      firstWordAt: 5.5,
      firstFaceAt: 5.5,
      firstTextAt: null,
      hasCaptions: true,
      facesChecked: true,
      openingLoudness: null,
      laughsChecked: false,
      cutsInFirst3: 2,
    });
    const lines = measureLines(m);
    expect(lines).toEqual([
      { label: "First close face", value: "big (30% of the picture)" },
      { label: "First spoken word", value: "5.5 s" },
      { label: "First words on screen", value: "none" },
      { label: "First laugh", value: "not checked" },
      { label: "Opening sound", value: "unknown" },
      { label: "Cuts in first 3 s", value: "2" },
      { label: "Opens on a still", value: "4.0 s" },
    ]);
  });

  it("shows small face size in measureLines", () => {
    const m = makeMeasures({
      faceSize: { kind: "small", at: 0.5, size: 0.15, face: null },
    });
    const lines = measureLines(m);
    const faceLine = lines.find((l) => l.label === "First close face");
    expect(faceLine?.value).toBe("small (15% of the picture)");
  });

  it("shows unknown for First spoken word when there are no captions", () => {
    const m = makeMeasures({ hasCaptions: false, firstWordAt: null });
    const lines = measureLines(m);
    const spoken = lines.find((l) => l.label === "First spoken word");
    expect(spoken?.value).toBe("unknown");
  });
});

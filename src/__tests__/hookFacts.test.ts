// @vitest-environment node
import { describe, it, expect } from "vitest";
import { hookFacts } from "@/lib/coach/hookFacts";
import { hookVerdict } from "@/lib/coach/hookVerdict";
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

describe("hookFacts", () => {
  it("returns empty string for null", () => {
    expect(hookFacts(null)).toBe("");
  });

  it("returns stale message for stale", () => {
    const res = hookFacts("stale");
    expect(res).toContain("Measure again");
    expect(res).toContain("Hook tab");
  });

  it("formats weak hook report correctly", () => {
    const m = makeMeasures({
      stillSeconds: 4,
      firstWordAt: 5.5,
      firstFaceAt: 5.5,
      firstTextAt: null,
      hasCaptions: true,
      facesChecked: true,
      openingLoudness: 100,
      laughsChecked: false,
      faceSize: { kind: "none", at: 0, size: 0, face: null },
    });
    const v = hookVerdict(m);
    expect(v.level).toBe("weak");
    expect(v.bad.length).toBe(4);
    expect(v.good.length).toBe(1);

    const res = hookFacts({ verdict: v, measures: m });
    expect(res).toContain("Weak hook, 1 of 5 checks pass");
    expect(res).toContain("No face found in the first second");
    expect(res).toContain("The first spoken words come at 5.5 s");
    expect(res).toContain("Nothing to read in the first 3 s");
    expect(res).toContain("It opens on a still picture for 4.0 s");
    expect(res).toContain("Measured: First close face: none found; First spoken word: 5.5 s; First words on screen: none; First laugh: not checked; Opening sound: 100% of average; Cuts in first 3 s: 0; Opens on a still: 4.0 s");
  });
});

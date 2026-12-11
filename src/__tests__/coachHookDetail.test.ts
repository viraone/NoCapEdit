// @vitest-environment node
import { describe, it, expect } from "vitest";
import { hookCheckDetails } from "@/lib/coach/hookDetail";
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

describe("hookCheckDetails", () => {
  it("always returns 4 items in the right order", () => {
    const d = hookCheckDetails(makeMeasures());
    expect(d.map(x => x.id)).toEqual(["face", "captions", "words", "sound"]);
    expect(d.map(x => x.title)).toEqual(["Close face", "Captions", "Words on screen", "Opening sound"]);
  });

  it("real weak case: face/captions/words bad, sound good, words note", () => {
    const m = makeMeasures({
      hasCaptions: false,
      firstWordAt: null,
      firstTextAt: null,
      facesChecked: true,
      firstFaceAt: null,
      firstSmallFaceAt: null,
      faceSize: { kind: "none", at: 0, size: 0, face: null },
      openingLoudness: 260,
    });
    const d = hookCheckDetails(m);
    const byId = Object.fromEntries(d.map(x => [x.id, x]));
    expect(byId.face.status).toBe("bad");
    expect(byId.captions.status).toBe("bad");
    expect(byId.words.status).toBe("bad");
    expect(byId.sound.status).toBe("good");
    expect(byId.words.note).toBe("Adding captions fixes this too.");
    expect(byId.sound.measured).toBe("260% of the video's average in the first 3 s");
  });

  it("strong case: all good", () => {
    const m = makeMeasures({
      firstFaceAt: 0.5,
      firstWordAt: 0.4,
      firstTextAt: 0.2,
      openingLoudness: 120,
    });
    const d = hookCheckDetails(m);
    expect(d.every(x => x.status === "good")).toBe(true);
  });

  it("middle case: all middle", () => {
    const m = makeMeasures({
      firstFaceAt: 2,
      firstWordAt: 2,
      firstTextAt: 1,
      openingLoudness: 70,
      faceSize: { kind: "big", at: 0.5, size: 0.3, face: null },
    });
    const d = hookCheckDetails(m);
    expect(d.filter(x => x.id !== "face").every(x => x.status === "middle")).toBe(true);
  });

  it("unchecked when facesChecked false and openingLoudness null", () => {
    const m = makeMeasures({
      facesChecked: false,
      openingLoudness: null,
      faceSize: null,
    });
    const d = hookCheckDetails(m);
    const byId = Object.fromEntries(d.map(x => [x.id, x]));
    expect(byId.face.status).toBe("unchecked");
    expect(byId.face.measured).toBe("Not checked");
    expect(byId.sound.status).toBe("unchecked");
    expect(byId.sound.measured).toBe("Not measured");
  });

  it("small-face case: measured text and note", () => {
    const m = makeMeasures({
      firstFaceAt: null,
      firstSmallFaceAt: 2.0,
      faceSize: { kind: "small", at: 0, size: 0.1, face: null },
    });
    const d = hookCheckDetails(m);
    const face = d.find(x => x.id === "face")!;
    expect(face.status).toBe("bad");
    expect(face.measured).toBe("Your face is small at the start (10% of the picture)");
    expect(face.note).toBe("Zoom in until your face fills more of the picture.");
  });

  it("targets are built from HOOK_TARGETS", () => {
    const d = hookCheckDetails(makeMeasures());
    const byId = Object.fromEntries(d.map(x => [x.id, x]));
    expect(byId.face.target).toBe("At least 18% of the picture's height by 1 s");
    expect(byId.captions.target).toBe("Captions starting by 1.5 s");
    expect(byId.words.target).toBe("Words on screen by 0.5 s");
    expect(byId.sound.target).toBe("At least 100% of average");
  });

  it("consistency: good/bad counts match hookVerdict for several measures", () => {
    const cases: Partial<HookMeasures>[] = [
      // strong
      { firstFaceAt: 0.5, firstWordAt: 0.4, firstTextAt: 0.2, openingLoudness: 120, faceSize: { kind: "big", at: 0.5, size: 0.3, face: null } },
      // weak (real case)
      { hasCaptions: false, firstWordAt: null, firstTextAt: null, firstFaceAt: null, firstSmallFaceAt: null, openingLoudness: 260, faceSize: { kind: "none", at: 0, size: 0, face: null } },
      // middle
      { firstFaceAt: 2, firstWordAt: 2, firstTextAt: 1, openingLoudness: 70, faceSize: { kind: "big", at: 0.5, size: 0.3, face: null } },
      // face late, captions late, words late, sound low
      { firstFaceAt: 4, firstWordAt: 4, firstTextAt: 4, openingLoudness: 30, faceSize: { kind: "none", at: 0, size: 0, face: null } },
      // face good, captions good, words bad, sound middle
      { firstFaceAt: 0.5, firstWordAt: 0.4, firstTextAt: null, openingLoudness: 70, faceSize: { kind: "big", at: 0.5, size: 0.3, face: null } },
      // face middle, captions bad (no captions), words good, sound good
      { firstFaceAt: 2, hasCaptions: false, firstWordAt: null, firstTextAt: 0.2, openingLoudness: 150, faceSize: { kind: "big", at: 0.5, size: 0.3, face: null } },
    ];
    for (const overrides of cases) {
      const m = makeMeasures({
        stillSeconds: 0,
        cutsInFirst3: 0,
        laughsChecked: false,
        ...overrides,
      });
      const d = hookCheckDetails(m);
      const v = hookVerdict(m);
      const goodCount = d.filter(x => x.status === "good").length;
      const badCount = d.filter(x => x.status === "bad").length;
      expect(goodCount, JSON.stringify(overrides)).toBe(v.good.length);
      expect(badCount, JSON.stringify(overrides)).toBe(v.bad.length);
    }
  });
});

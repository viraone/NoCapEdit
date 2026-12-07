import { describe, expect, it } from "vitest";
import { hookSummary, lineTone, openingTrack, laterLine } from "@/lib/coach/hookSummary";
import type { HookMeasures } from "@/lib/coach/hookMeasures";
import type { HookVerdict } from "@/lib/coach/hookVerdict";

const base: HookMeasures = {
  stillSeconds: 0,
  cutsInFirst3: 0,
  hasCaptions: true,
  firstWordAt: 1,
  firstTextAt: 0.2,
  openingText: "",
  laughsChecked: false,
  firstLaughAt: null,
  facesChecked: false,
  firstFaceAt: null,
  firstSmallFaceAt: null,
  openingLoudness: null,
  openingSpeech: "",
  firstOverlayAt: null,
  firstLoudAt: null,
};

describe("hookSummary", () => {
  it("computes passed and total", () => {
    const v: HookVerdict = { level: "okay", good: ["a", "b"], bad: ["c"] };
    const s = hookSummary(v);
    expect(s.passed).toBe(2);
    expect(s.total).toBe(3);
  });

  it("maps level to title", () => {
    expect(hookSummary({ level: "weak", good: [], bad: ["x"] }).title).toBe("Weak hook");
    expect(hookSummary({ level: "okay", good: [], bad: [] }).title).toBe("Okay hook");
    expect(hookSummary({ level: "strong", good: ["a", "b"], bad: [] }).title).toBe("Strong hook");
  });

  it("uses first bad point as headline", () => {
    const s = hookSummary({ level: "weak", good: ["g1"], bad: ["b1", "b2"] });
    expect(s.headline).toBe("b1");
    expect(s.rest).toEqual(["b2"]);
    expect(s.good).toEqual(["g1"]);
  });

  it("uses first good point as headline when no bad points", () => {
    const s = hookSummary({ level: "strong", good: ["g1", "g2"], bad: [] });
    expect(s.headline).toBe("g1");
    expect(s.rest).toEqual([]);
    expect(s.good).toEqual(["g2"]);
  });

  it("empty headline when no points", () => {
    const s = hookSummary({ level: "okay", good: [], bad: [] });
    expect(s.headline).toBe("");
    expect(s.good).toEqual([]);
  });
});

describe("lineTone", () => {
  it("face good/bad/none", () => {
    expect(lineTone("First close face", { ...base, facesChecked: true, firstFaceAt: 0.5 })).toBe("good");
    expect(lineTone("First close face", { ...base, facesChecked: true, firstFaceAt: 4 })).toBe("bad");
    expect(lineTone("First close face", { ...base, facesChecked: true, firstFaceAt: null })).toBe("bad");
    expect(lineTone("First close face", base)).toBe("none");
  });

  it("speech good/bad/none", () => {
    expect(lineTone("First spoken word", { ...base, hasCaptions: true, firstWordAt: 1 })).toBe("good");
    expect(lineTone("First spoken word", { ...base, hasCaptions: false })).toBe("none");
    expect(lineTone("First spoken word", { ...base, hasCaptions: true, firstWordAt: 4 })).toBe("bad");
    expect(lineTone("First spoken word", { ...base, hasCaptions: true, firstWordAt: 2 })).toBe("none");
  });

  it("speech is neutral when captions are missing", () => {
    expect(lineTone("First spoken word", { ...base, hasCaptions: false })).toBe("none");
  });

  it("text good/bad", () => {
    expect(lineTone("First words on screen", { ...base, firstTextAt: 0.2 })).toBe("good");
    expect(lineTone("First words on screen", { ...base, firstTextAt: null })).toBe("bad");
    expect(lineTone("First words on screen", { ...base, firstTextAt: 4 })).toBe("bad");
    expect(lineTone("First words on screen", { ...base, firstTextAt: 2 })).toBe("none");
  });

  it("laugh good/warn/none", () => {
    expect(lineTone("First laugh", { ...base, laughsChecked: true, firstLaughAt: 3 })).toBe("good");
    expect(lineTone("First laugh", { ...base, laughsChecked: true, firstLaughAt: 8 })).toBe("warn");
    expect(lineTone("First laugh", base)).toBe("none");
  });

  it("sound good/bad/none", () => {
    expect(lineTone("Opening sound", { ...base, openingLoudness: 120 })).toBe("good");
    expect(lineTone("Opening sound", { ...base, openingLoudness: 30 })).toBe("bad");
    expect(lineTone("Opening sound", { ...base, openingLoudness: 70 })).toBe("none");
    expect(lineTone("Opening sound", base)).toBe("none");
  });

  it("other labels are none", () => {
    expect(lineTone("Cuts in first 3 s", base)).toBe("none");
    expect(lineTone("Opens on a still", base)).toBe("none");
    expect(lineTone("Opens on a still", { ...base, stillSeconds: 2 })).toBe("bad");
  });
});

describe("openingTrack", () => {
  it("computes span, stillTo and marks with alternating rows", () => {
    const m: HookMeasures = {
      ...base,
      stillSeconds: 2,
      firstTextAt: 0,
      firstWordAt: 5.6,
      facesChecked: true,
      firstFaceAt: 8,
      laughsChecked: true,
      firstLaughAt: 8.4,
    };
    const t = openingTrack(m, 8);
    expect(t.span).toBe(8);
    expect(t.stillTo).toBe(2);
    expect(t.marks.map(x => x.id)).toEqual(["words", "speech", "face", "laugh"]);
    expect(t.marks.map(x => x.row)).toEqual([0, 1, 0, 1]);
    expect(t.marks[0].text).toBe("Words 0.0");
    expect(t.marks[1].text).toBe("First word 5.6");
    expect(t.marks[2].text).toBe("Face 8.0");
    expect(t.marks[3].text).toBe("Laugh 8.4");
  });

  it("omits face and laugh marks when not checked", () => {
    const m: HookMeasures = { ...base, firstTextAt: 1, firstWordAt: 2 };
    const t = openingTrack(m, 0);
    expect(t.marks.map(x => x.id)).toEqual(["words", "speech"]);
  });

  it("omits marks later than 30 and rounds span up", () => {
    const m: HookMeasures = { ...base, firstTextAt: 1, firstWordAt: 31 };
    const t = openingTrack(m, 0);
    expect(t.marks.map(x => x.id)).toEqual(["words"]);
    expect(t.span).toBe(8);
  });

  it("clamps stillTo to span", () => {
    const m: HookMeasures = { ...base, stillSeconds: 20, firstTextAt: 1 };
    const t = openingTrack(m, 0);
    expect(t.span).toBe(8);
    expect(t.stillTo).toBe(8);
  });

  it("laugh at 20.5 with lastStillAt 8 gives span 8 and laugh mark still present", () => {
    const m: HookMeasures = {
      ...base,
      stillSeconds: 8,
      firstTextAt: null,
      firstWordAt: null,
      laughsChecked: true,
      firstLaughAt: 20.5,
    };
    const t = openingTrack(m, 8);
    expect(t.span).toBe(8);
    const laugh = t.marks.find((x) => x.id === "laugh");
    expect(laugh).toBeDefined();
    expect(laugh!.at).toBe(20.5);
  });
});

describe("laterLine", () => {
  it("words wording", () => {
    expect(laterLine("words", 9.4)).toBe("First words on screen at 9.4 s, after this strip");
  });
  it("speech wording", () => {
    expect(laterLine("speech", 9.4)).toBe("First spoken word at 9.4 s, after this strip");
  });
  it("face wording", () => {
    expect(laterLine("face", 9.4)).toBe("First close face at 9.4 s, after this strip");
  });
  it("laugh wording", () => {
    expect(laterLine("laugh", 20.5)).toBe("First laugh at 20.5 s, after this strip");
  });
});

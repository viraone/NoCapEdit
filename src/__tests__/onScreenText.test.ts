import { describe, it, expect } from "vitest";
import { judgeOnScreenText, pickSampleMoments, pickTimelineMoments, judgeChangingSubtitles } from "@/lib/captions/onScreenText";

const S = [
  "alpha bravo charlie delta",
  "echo foxtrot golf hotel",
  "india juliet kilo lima",
  "mike november oscar papa",
  "quebec romeo sierra tango",
  "uniform victor whiskey xray",
  "yankee zulu alpha bravo",
  "charlie delta echo foxtrot",
];

describe("judgeOnScreenText", () => {
  it("yes when captions read correctly in 6 of 8 frames", () => {
    const frames = S.map((s, i) => ({ heard: s, seen: i < 6 ? s : `junk${i} xyz${i}` }));
    expect(judgeOnScreenText(frames)).toBe("yes");
  });

  it("yes when one spoken word per frame read in 5 of 8", () => {
    const frames = S.map((s, i) => ({ heard: s, seen: i < 5 ? s.split(" ")[0] : `junk${i} xyz${i}` }));
    expect(judgeOnScreenText(frames)).toBe("yes");
  });

  it("no when a sign is read on all frames while heard contains comedy", () => {
    const frames = S.map((s) => ({ heard: `comedy ${s}`, seen: "COMEDY CLUB" }));
    expect(judgeOnScreenText(frames)).toBe("no");
  });

  it("no when different junk on every frame", () => {
    const frames = S.map((s, i) => ({ heard: s, seen: `junk${i} xyz${i}` }));
    expect(judgeOnScreenText(frames)).toBe("no");
  });

  it("unsure with exactly 2 good frames of 8", () => {
    const frames = S.map((s, i) => ({ heard: s, seen: i < 2 ? s : `junk${i} xyz${i}` }));
    expect(judgeOnScreenText(frames)).toBe("unsure");
  });

  it("counts a one-letter slip as matched", () => {
    const heard = "people talking loudly";
    const seen = "peopie talking loudly";
    const frames = S.map((s, i) => ({ heard: i === 0 ? heard : s, seen: i === 0 ? seen : (i < 6 ? s : `junk${i} xyz${i}`) }));
    expect(judgeOnScreenText(frames)).toBe("yes");
  });

  it("not yes with 2 frames only", () => {
    const frames = [
      { heard: S[0], seen: S[0] },
      { heard: S[1], seen: S[1] },
    ];
    expect(judgeOnScreenText(frames)).not.toBe("yes");
  });

  it("no for empty list", () => {
    expect(judgeOnScreenText([])).toBe("no");
  });
});

describe("pickSampleMoments", () => {
  const mk = (n: number) => Array.from({ length: n }, (_, i) => ({ start: i * 2, end: i * 2 + 1, text: `cue ${i}` }));

  it("40 cues give 8 moments in time order including first and last", () => {
    const m = pickSampleMoments(mk(40));
    expect(m.length).toBe(8);
    expect(m[0].time).toBe(0.5);
    expect(m[7].time).toBe(78.5);
    for (let i = 1; i < m.length; i++) expect(m[i].time).toBeGreaterThan(m[i - 1].time);
  });

  it("3 cues give 3", () => {
    expect(pickSampleMoments(mk(3)).length).toBe(3);
  });

  it("skips blank cues", () => {
    const cues = [{ start: 0, end: 1, text: "  " }, ...mk(3)];
    expect(pickSampleMoments(cues, 3).length).toBe(3);
  });

  it("uses middle word timing", () => {
    const cue = { start: 0, end: 10, text: "a b c", words: [{ text: "a", start: 0, end: 1 }, { text: "b", start: 4, end: 6 }, { text: "c", start: 8, end: 10 }] };
    expect(pickSampleMoments([cue])[0].time).toBe(5);
  });

  it("heard includes neighbouring cue within 1.5s and not far one", () => {
    const cues = [
      { start: 0, end: 1, text: "near" },
      { start: 2, end: 3, text: "target" },
      { start: 10, end: 11, text: "far" },
    ];
    const m = pickSampleMoments(cues, 1);
    expect(m[0].heard).toContain("near");
    expect(m[0].heard).not.toContain("far");
  });
});

describe("pickTimelineMoments", () => {
  it("returns 6 ascending moments inside [0.12*d, 0.88*d]", () => {
    const d = 10;
    const m = pickTimelineMoments(d);
    expect(m.length).toBe(6);
    const min = 0.12 * d;
    const max = 0.88 * d;
    for (const moment of m) {
      expect(moment.time).toBeGreaterThanOrEqual(min);
      expect(moment.time).toBeLessThanOrEqual(max);
      expect(moment.heard).toBe("");
    }
    for (let i = 1; i < m.length; i++) {
      expect(m[i].time).toBeGreaterThan(m[i - 1].time);
    }
  });

  it("returns empty for duration < 3", () => {
    expect(pickTimelineMoments(2.9)).toEqual([]);
  });
});

describe("judgeChangingSubtitles", () => {
  it("yes for changing subtitle words across frames", () => {
    const frames = [
      { heard: "", seen: "alpha bravo charlie delta" },
      { heard: "", seen: "echo foxtrot golf hotel" },
      { heard: "", seen: "india juliet kilo lima" },
      { heard: "", seen: "mike november oscar papa" },
    ];
    expect(judgeChangingSubtitles(frames)).toBe("yes");
  });

  it("no for identical sign/watermark words repeated on every frame", () => {
    const frames = [
      { heard: "", seen: "watermark logo" },
      { heard: "", seen: "watermark logo" },
      { heard: "", seen: "watermark logo" },
      { heard: "", seen: "watermark logo" },
    ];
    expect(judgeChangingSubtitles(frames)).toBe("no");
  });

  it("no for empty frames", () => {
    expect(judgeChangingSubtitles([])).toBe("no");
  });
});

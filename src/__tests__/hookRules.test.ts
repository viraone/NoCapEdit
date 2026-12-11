import { describe, expect, it } from "vitest";
import {
  clearSpot,
  coveredShare,
  faceBoxFromPose,
  fromPiece,
  holdTitle,
  openingStart,
  panForFace,
  titleAtStart,
  titleCover,
  zoomForFace,
  faceSize,
} from "@/lib/coach/hookRules";

describe("openingStart", () => {
  it("returns null for empty cues", () => {
    expect(openingStart([])).toBeNull();
  });

  it("returns null when no cue has a letter or digit", () => {
    expect(openingStart([{ start: 0, text: "..." }])).toBeNull();
    expect(openingStart([{ start: 0, text: "!!!" }])).toBeNull();
  });

  it("picks the cue with the smallest start that has a letter/digit", () => {
    const result = openingStart([
      { start: 5, text: "Hello" },
      { start: 1, text: "World" },
      { start: 3, text: "Foo" },
    ]);
    expect(result).toEqual({ kind: "ok", word: "World" });
  });

  it("ignores cues without letters/digits when finding smallest start", () => {
    const result = openingStart([
      { start: 0, text: "..." },
      { start: 1, text: "Hello" },
    ]);
    expect(result).toEqual({ kind: "ok", word: "Hello" });
  });

  it("extracts first word with letter/digit and strips punctuation", () => {
    const result = openingStart([
      { start: 0, text: "know, it's a PC" },
      { start: 1, text: "comedy. It's important" },
      { start: 3, text: "But I don't" },
    ]);
    expect(result).toEqual({ kind: "midSentence", word: "know" });
  });

  it("strips leading punctuation from word", () => {
    const result = openingStart([{ start: 0, text: "\"Huckleberry Finn\"" }]);
    expect(result).toEqual({ kind: "ok", word: "Huckleberry" });
  });

  it("detects filler words", () => {
    const fillers = ["um", "uh", "er", "erm", "and", "but", "so", "or", "because", "cause", "'cause"];
    for (const filler of fillers) {
      const result = openingStart([{ start: 0, text: `${filler} I got a job` }]);
      const expectedWord = filler === "'cause" ? "cause" : filler;
      expect(result).toEqual({ kind: "filler", word: expectedWord });
    }
  });

  it("filler detection is case-insensitive", () => {
    const result = openingStart([{ start: 0, text: "So I got a job" }]);
    expect(result).toEqual({ kind: "filler", word: "So" });
  });

  it("filler wins over midSentence", () => {
    // "so" is filler, and text starts with lowercase, and another cue starts with capital
    const result = openingStart([
      { start: 0, text: "so I got a job" },
      { start: 1, text: "But then" },
    ]);
    expect(result).toEqual({ kind: "filler", word: "so" });
  });

  it("detects midSentence when text starts with ...", () => {
    const result = openingStart([{ start: 0, text: "...hello there" }]);
    expect(result).toEqual({ kind: "midSentence", word: "hello" });
  });

  it("detects midSentence when text starts with ellipsis character", () => {
    const result = openingStart([{ start: 0, text: "\u2026hello there" }]);
    expect(result).toEqual({ kind: "midSentence", word: "hello" });
  });

  it("detects midSentence when word is lowercase, no capital, and some cue starts with capital", () => {
    const result = openingStart([
      { start: 0, text: "know, it's a PC" },
      { start: 1, text: "comedy. It's important" },
      { start: 3, text: "But I don't" },
    ]);
    expect(result).toEqual({ kind: "midSentence", word: "know" });
  });

  it("returns ok when word is lowercase but no cue starts with capital", () => {
    const result = openingStart([
      { start: 0, text: "hello there" },
      { start: 1, text: "my friends" },
    ]);
    expect(result).toEqual({ kind: "ok", word: "hello" });
  });

  it("returns ok when word starts with capital", () => {
    const result = openingStart([{ start: 0, text: "A lot of parents" }]);
    expect(result).toEqual({ kind: "ok", word: "A" });
  });

  it("returns ok for word with capital somewhere (like iPhone)", () => {
    const result = openingStart([
      { start: 0, text: "iPhone is great" },
      { start: 1, text: "But then" },
    ]);
    expect(result).toEqual({ kind: "ok", word: "iPhone" });
  });

  it("returns ok for uncased script like Japanese", () => {
    const result = openingStart([{ start: 0, text: "こんにちは 123" }]);
    expect(result).toEqual({ kind: "ok", word: "こんにちは" });
  });

  it("handles accented characters correctly", () => {
    const result = openingStart([{ start: 0, text: "¿Qué pasa?" }]);
    expect(result).toEqual({ kind: "ok", word: "Qué" });
  });

  it("detects midSentence for accented lowercase word with capital cue", () => {
    const result = openingStart([
      { start: 0, text: "étais là" },
      { start: 1, text: "Oui" },
    ]);
    expect(result).toEqual({ kind: "midSentence", word: "étais" });
  });

  it("returns ok for digit-starting word", () => {
    const result = openingStart([{ start: 0, text: "3D printing" }]);
    expect(result).toEqual({ kind: "ok", word: "3D" });
  });

  it("handles cues with only punctuation before first word", () => {
    const result = openingStart([{ start: 0, text: "... Hello world" }]);
    expect(result).toEqual({ kind: "midSentence", word: "Hello" });
  });

  it("midSentence via ellipsis even if word starts with capital", () => {
    const result = openingStart([{ start: 0, text: "...Hello world" }]);
    expect(result).toEqual({ kind: "midSentence", word: "Hello" });
  });
});

describe("titleAtStart", () => {
  it("returns none for empty texts", () => {
    expect(titleAtStart([], 60)).toEqual({ kind: "none", at: 0 });
  });

  it("returns none for blank texts", () => {
    expect(titleAtStart([{ start: 0, end: 5, text: "   " }], 60)).toEqual({ kind: "none", at: 0 });
  });

  it("returns ok for single title covering enough time", () => {
    expect(titleAtStart([{ start: 0, end: 5, text: "A" }], 60)).toEqual({ kind: "ok", at: 5 });
  });

  it("returns late if no title starts at 0", () => {
    expect(titleAtStart([{ start: 2, end: 8, text: "A" }], 60)).toEqual({ kind: "late", at: 2 });
  });

  it("returns short if coverage is insufficient", () => {
    expect(titleAtStart([{ start: 0, end: 1.5, text: "A" }], 60)).toEqual({ kind: "short", at: 1.5 });
  });

  it("returns ok for back-to-back titles", () => {
    expect(titleAtStart([{ start: 0, end: 1.5, text: "A" }, { start: 1.5, end: 4, text: "B" }], 60)).toEqual({ kind: "ok", at: 4 });
  });

  it("returns ok for short video where coverage meets duration", () => {
    expect(titleAtStart([{ start: 0, end: 2, text: "A" }], 2)).toEqual({ kind: "ok", at: 2 });
  });

  it("handles unordered inputs correctly", () => {
    expect(titleAtStart([{ start: 1.5, end: 4, text: "B" }, { start: 0, end: 1.5, text: "A" }], 60)).toEqual({ kind: "ok", at: 4 });
  });

  it("ignores blank texts in coverage calculation", () => {
    expect(titleAtStart([{ start: 0, end: 1, text: "A" }, { start: 1, end: 2, text: "  " }, { start: 2, end: 4, text: "B" }], 60)).toEqual({ kind: "short", at: 1 });
  });

  it("returns none when the only text starts after the late-title limit", () => {
    expect(titleAtStart([{ start: 40.85, end: 45, text: "Friday, December 4 at the Rickshaw" }], 60)).toEqual({ kind: "none", at: 0 });
  });

  it("treats a text at 5s as the title and ignores one at 40s", () => {
    expect(
      titleAtStart([{ start: 5, end: 8, text: "A" }, { start: 40, end: 45, text: "End card" }], 60)
    ).toEqual({ kind: "late", at: 5 });
  });

  it("ignores an end-card line at 40s when a title at 0s exists (short verdict unchanged)", () => {
    expect(
      titleAtStart([{ start: 0, end: 1.5, text: "A" }, { start: 40, end: 45, text: "End card" }], 60)
    ).toEqual({ kind: "short", at: 1.5 });
  });
});

describe("holdTitle", () => {
  it("returns [] when only blank texts", () => {
    expect(
      holdTitle([{ id: "1", start: 0, end: 5, text: "   " }], 60)
    ).toEqual([]);
  });

  it("a 8-11 -> [{a,0,3}]", () => {
    expect(
      holdTitle([{ id: "a", start: 8, end: 11, text: "A" }], 60)
    ).toEqual([{ id: "a", start: 0, end: 3 }]);
  });

  it("a 4-6, duration 8.1 -> [{a,0,3}]", () => {
    expect(
      holdTitle([{ id: "a", start: 4, end: 6, text: "A" }], 8.1)
    ).toEqual([{ id: "a", start: 0, end: 3 }]);
  });

  it("a 4-10 -> [{a,0,6}]", () => {
    expect(
      holdTitle([{ id: "a", start: 4, end: 10, text: "A" }], 60)
    ).toEqual([{ id: "a", start: 0, end: 6 }]);
  });

  it("a 0-2 -> [{a,0,3}]", () => {
    expect(
      holdTitle([{ id: "a", start: 0, end: 2, text: "A" }], 60)
    ).toEqual([{ id: "a", start: 0, end: 3 }]);
  });

  it("a 1-2 -> [{a,0,3}]", () => {
    expect(
      holdTitle([{ id: "a", start: 1, end: 2, text: "A" }], 60)
    ).toEqual([{ id: "a", start: 0, end: 3 }]);
  });

  it("a 1-4 -> [{a,0,4}]", () => {
    expect(
      holdTitle([{ id: "a", start: 1, end: 4, text: "A" }], 60)
    ).toEqual([{ id: "a", start: 0, end: 4 }]);
  });

  it("a 0-1, b 1.05-2 -> [{b,1.05,3}] (a unchanged)", () => {
    expect(
      holdTitle([
        { id: "a", start: 0, end: 1, text: "A" },
        { id: "b", start: 1.05, end: 2, text: "B" },
      ], 60)
    ).toEqual([{ id: "b", start: 1.05, end: 3 }]);
  });

  it("a 0-1, b 2-2.5 -> [{a,0,2},{b,2,3}]", () => {
    expect(
      holdTitle([
        { id: "a", start: 0, end: 1, text: "A" },
        { id: "b", start: 2, end: 2.5, text: "B" },
      ], 60)
    ).toEqual([
      { id: "a", start: 0, end: 2 },
      { id: "b", start: 2, end: 3 },
    ]);
  });

  it("a 0-2, b 10-12 -> [{a,0,3}]", () => {
    expect(
      holdTitle([
        { id: "a", start: 0, end: 2, text: "A" },
        { id: "b", start: 10, end: 12, text: "B" },
      ], 60)
    ).toEqual([{ id: "a", start: 0, end: 3 }]);
  });

  it("a 0-1, duration 2 -> [{a,0,2}]", () => {
    expect(
      holdTitle([{ id: "a", start: 0, end: 1, text: "A" }], 2)
    ).toEqual([{ id: "a", start: 0, end: 2 }]);
  });

  it("a 0-3 -> []", () => {
    expect(
      holdTitle([{ id: "a", start: 0, end: 3, text: "A" }], 60)
    ).toEqual([]);
  });

  it("a 0-1, b 1-2.2, c 2.2-2.4 -> [{c,2.2,3}]", () => {
    expect(
      holdTitle([
        { id: "a", start: 0, end: 1, text: "A" },
        { id: "b", start: 1, end: 2.2, text: "B" },
        { id: "c", start: 2.2, end: 2.4, text: "C" },
      ], 60)
    ).toEqual([{ id: "c", start: 2.2, end: 3 }]);
  });

  it("a 0-2.97 -> [{a,0,3}]", () => {
    expect(
      holdTitle([{ id: "a", start: 0, end: 2.97, text: "A" }], 60)
    ).toEqual([{ id: "a", start: 0, end: 3 }]);
  });

  it("a 0-2.5, b 0.5-1 -> [{a,0,3}]", () => {
    expect(
      holdTitle([
        { id: "a", start: 0, end: 2.5, text: "A" },
        { id: "b", start: 0.5, end: 1, text: "B" },
      ], 60)
    ).toEqual([{ id: "a", start: 0, end: 3 }]);
  });

  it("returns [] when the only text starts after the late-title limit", () => {
    expect(
      holdTitle([{ id: "a", start: 40.85, end: 45, text: "Friday, December 4 at the Rickshaw" }], 60)
    ).toEqual([]);
  });

  it("moves only the 5s overlay and never touches the 40s one", () => {
    expect(
      holdTitle([
        { id: "a", start: 5, end: 8, text: "A" },
        { id: "b", start: 40, end: 45, text: "End card" },
      ], 60)
    ).toEqual([{ id: "a", start: 0, end: 3 }]);
  });

  it("a 0-2, b 40-45 -> [{a,0,3}] (end card ignored)", () => {
    expect(
      holdTitle([
        { id: "a", start: 0, end: 2, text: "A" },
        { id: "b", start: 40, end: 45, text: "End card" },
      ], 60)
    ).toEqual([{ id: "a", start: 0, end: 3 }]);
  });

  it("applies changes and checks titleAtStart is ok", () => {
    const inputs = [
      [
        { id: "a", start: 0, end: 1, text: "A" },
        { id: "b", start: 1, end: 2.2, text: "B" },
        { id: "c", start: 2.2, end: 2.4, text: "C" },
      ],
      [{ id: "a", start: 0, end: 2.97, text: "A" }],
      [
        { id: "a", start: 0, end: 2.5, text: "A" },
        { id: "b", start: 0.5, end: 1, text: "B" },
      ],
      [
        { id: "a", start: 0, end: 1, text: "A" },
        { id: "b", start: 2, end: 2.5, text: "B" },
      ],
    ];

    for (const texts of inputs) {
      const changes = holdTitle(texts, 60);
      const applied = texts.map((t) => {
        const change = changes.find((c) => c.id === t.id);
        return change ? { ...t, start: change.start, end: change.end } : t;
      });
      expect(titleAtStart(applied, 60).kind).toBe("ok");
    }
  });
});

describe("faceBoxFromPose", () => {
  it("returns null when nose unseen", () => {
    const lm = [
      { x: 0.5, y: 0.5, visibility: 0 },
      { x: 0.4, y: 0.4, visibility: 1 },
      { x: 0.6, y: 0.4, visibility: 1 },
      { x: 0.5, y: 0.6, visibility: 1 },
    ];
    expect(faceBoxFromPose(lm, 100, 100)).toBeNull();
  });

  it("centres box on nose with h = eyeMouth*2.6/height when ears unseen", () => {
    // indices: 0=nose, 2=leftEye, 5=rightEye, 9=leftMouth, 10=rightMouth, 7=leftEar, 8=rightEar
    const lm: { x: number; y: number; visibility: number }[] = new Array(13).fill({ x: 0, y: 0, visibility: 0 });
    lm[0] = { x: 0.5, y: 0.5, visibility: 1 };   // nose
    lm[2] = { x: 0.4, y: 0.4, visibility: 1 };   // left eye
    lm[5] = { x: 0.6, y: 0.4, visibility: 1 };   // right eye
    lm[9] = { x: 0.45, y: 0.6, visibility: 1 };  // left mouth
    lm[10] = { x: 0.55, y: 0.6, visibility: 1 }; // right mouth
    lm[7] = { x: 0.3, y: 0.5, visibility: 0 };   // left ear (unseen)
    lm[8] = { x: 0.7, y: 0.5, visibility: 0 };   // right ear (unseen)
    const box = faceBoxFromPose(lm, 100, 100);
    expect(box).not.toBeNull();
    // eyeMouth = |0.4*100 - 0.6*100| = 20, faceH = 20*2.6 = 52, h = 52/100 = 0.52
    expect(box!.h).toBeCloseTo(0.52, 5);
    expect(box!.x + box!.w / 2).toBeCloseTo(0.5, 5);
    expect(box!.y + box!.h / 2).toBeCloseTo(0.5, 5);
  });
});

describe("coveredShare", () => {
  it("returns 0.5 for half overlap", () => {
    const face = { x: 0, y: 0, w: 0.2, h: 0.2 };
    const title = { x: 0, y: 0, w: 0.1, h: 0.2 };
    expect(coveredShare(face, title)).toBeCloseTo(0.5, 5);
  });

  it("returns 0 for no overlap", () => {
    const face = { x: 0, y: 0, w: 0.2, h: 0.2 };
    const title = { x: 0.5, y: 0.5, w: 0.2, h: 0.2 };
    expect(coveredShare(face, title)).toBe(0);
  });
});

describe("titleCover", () => {
  it("returns null when no titles", () => {
    expect(titleCover([{ time: 0, face: { x: 0, y: 0, w: 0.1, h: 0.1 }, titles: [] }])).toBeNull();
  });

  it("returns noFace when face is null", () => {
    const result = titleCover([{ time: 0, face: null, titles: [{ x: 0, y: 0, w: 0.1, h: 0.1 }] }]);
    expect(result!.kind).toBe("noFace");
  });

  it("returns clear for small share", () => {
    // face area = 0.4*0.4 = 0.16, overlap = 0.1*0.08 = 0.008, share = 0.008/0.16 = 0.05
    const face = { x: 0, y: 0, w: 0.4, h: 0.4 };
    const title = { x: 0, y: 0, w: 0.1, h: 0.08 };
    const result = titleCover([{ time: 0, face, titles: [title] }]);
    expect(result!.kind).toBe("clear");
  });

  it("returns covered with at = sample time for large share", () => {
    const face = { x: 0, y: 0, w: 0.2, h: 0.2 };
    const title = { x: 0, y: 0, w: 0.2, h: 0.2 };
    const result = titleCover([{ time: 1.5, face, titles: [title] }]);
    expect(result!.kind).toBe("covered");
    expect(result!.at).toBe(1.5);
  });
});

describe("fromPiece", () => {
  it("maps a piece box to fractions of the whole picture", () => {
    const result = fromPiece({ x: 0.5, y: 0.5, w: 0.2, h: 0.1 }, 0.4, 0.2, 0.6);
    expect(result.x).toBeCloseTo(0.7, 5);
    expect(result.y).toBeCloseTo(0.5, 5);
    expect(result.w).toBeCloseTo(0.12, 5);
    expect(result.h).toBeCloseTo(0.06, 5);
  });
});

describe("clearSpot", () => {
  it("finds nearest clear y", () => {
    const rectAt = (y: number) => ({ x: 0.2, y: y - 0.04, w: 0.6, h: 0.08 });
    const face = { x: 0.4, y: 0.2, w: 0.2, h: 0.16 };
    expect(clearSpot(rectAt, 0.32, [face])).toBe(0.4);
  });

  it("returns null when title too tall", () => {
    const rectAt = () => ({ x: 0, y: 0, w: 1, h: 0.7 });
    const face = { x: 0.4, y: 0.2, w: 0.2, h: 0.16 };
    expect(clearSpot(rectAt, 0.32, [face])).toBeNull();
  });
});

describe("faceSize", () => {
  it("returns big at 0.5s", () => {
    const samples = [
      { time: 0.5, face: { x: 0, y: 0, w: 0.2, h: 0.2 } },
    ];
    const result = faceSize(samples);
    expect(result).toEqual({
      kind: "big",
      at: 0.5,
      size: 0.2,
      face: { x: 0, y: 0, w: 0.2, h: 0.2 },
    });
  });

  it("ignores big face at 2s", () => {
    const samples = [
      { time: 0.5, face: { x: 0, y: 0, w: 0.1, h: 0.1 } },
      { time: 2.0, face: { x: 0, y: 0, w: 0.2, h: 0.2 } },
    ];
    const result = faceSize(samples);
    expect(result!.kind).toBe("small");
    expect(result!.at).toBe(0.5);
  });

  it("small keeps the largest", () => {
    const samples = [
      { time: 0.1, face: { x: 0, y: 0, w: 0.1, h: 0.1 } },
      { time: 0.2, face: { x: 0, y: 0, w: 0.15, h: 0.15 } },
      { time: 0.3, face: { x: 0, y: 0, w: 0.1, h: 0.1 } },
    ];
    const result = faceSize(samples);
    expect(result!.kind).toBe("small");
    expect(result!.size).toBe(0.15);
    expect(result!.at).toBe(0.2);
  });

  it("returns none if no faces", () => {
    const samples = [
      { time: 0.1, face: null },
      { time: 0.2, face: null },
    ];
    const result = faceSize(samples);
    expect(result).toEqual({ kind: "none", at: 0, size: 0, face: null });
  });

  it("returns null for no samples", () => {
    expect(faceSize([])).toBeNull();
  });
});

describe("zoomForFace", () => {
  it("calculates zoom", () => {
    expect(zoomForFace(1, 0.1)).toBe(2);
  });

  it("never below zoom", () => {
    expect(zoomForFace(1.5, 0.3)).toBe(1.5);
  });

  it("never above 4", () => {
    expect(zoomForFace(3, 0.1)).toBe(4);
  });
});

describe("panForFace", () => {
  it("centers face at 0.5, 0.35", () => {
    const face = { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }; // center 0.5, 0.5
    const picture = { x: 0, y: 0, w: 1, h: 1 };
    const result = panForFace(face, picture, 2);
    expect(result.x).toBeCloseTo(0, 5);
    expect(result.y).toBeCloseTo(-0.15, 5);
  });

  it("handles off-center face", () => {
    const face = { x: 0.15, y: 0.4, w: 0.2, h: 0.2 }; // center 0.25, 0.5
    const picture = { x: 0, y: 0, w: 1, h: 1 };
    const result = panForFace(face, picture, 2);
    expect(result.x).toBeCloseTo(0.5, 5);
    expect(result.y).toBeCloseTo(-0.15, 5);
  });
});

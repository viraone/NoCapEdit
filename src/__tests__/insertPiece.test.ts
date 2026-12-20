import { describe, expect, it } from "vitest";
import { insertPiece } from "@/lib/coach/insertPiece";
import { createClip, createProject, createTextOverlay } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";

function makeProject() {
  const clipA = createClip({ assetId: "a1", name: "A", duration: 100, width: 1920, height: 1080, hasAudio: true });
  clipA.inPoint = 0;
  clipA.outPoint = 4;
  const clipB = createClip({ assetId: "a1", name: "B", duration: 100, width: 1920, height: 1080, hasAudio: true });
  clipB.inPoint = 20;
  clipB.outPoint = 26;
  const cues = [
    { id: "c1", start: 1, end: 2, text: "hello there", words: [{ start: 1, end: 1.5, text: "hello" }, { start: 1.5, end: 2, text: "there" }] },
    { id: "c2", start: 5, end: 6, text: "later", words: [{ start: 5, end: 6, text: "later" }] },
  ];
  const overlays = [
    createTextOverlay("title", 0, 3),
    createTextOverlay("title", 6, 8),
    createTextOverlay("title", 2, 7),
  ];
  const voiceovers = [{ id: "v1", assetId: "va1", name: "vo", text: "vo", start: 7, duration: 1, volume: 1 }];
  return createProject({ clips: [clipA, clipB], overlays, cues, voiceovers });
}

const order = (p: ReturnType<typeof makeProject>) =>
  layoutClips(p.clips).map((l) => [Math.round(l.clip.inPoint), Math.round(l.clip.outPoint)]);

const length = (p: ReturnType<typeof makeProject>) => layoutClips(p.clips).at(-1)!.end;

describe("insertPiece", () => {
  it("inserts at 4 with one segment", () => {
    const draft = makeProject();
    const res = insertPiece(draft, {
      at: 4,
      segments: [{ start: 10, end: 13, pan: { x: 0.4, y: 0 } }],
      words: [{ text: "new", start: 10.5, end: 11 }, { text: "words", start: 11, end: 11.5 }],
    });
    expect(res).toHaveLength(1);
    expect(order(draft)).toEqual([[0, 4], [10, 13], [20, 26]]);
    const newClip = draft.clips[1];
    expect(newClip.assetId).toBe("a1");
    expect(newClip.inPoint).toBe(10);
    expect(newClip.outPoint).toBe(13);
    expect(newClip.pan.x).toBeCloseTo(0.4);
    expect(newClip.zoom).toBe(1);
    expect(newClip.speed).toBe(1);
    expect(draft.clips[0].inPoint).toBe(0);
    expect(draft.clips[0].outPoint).toBe(4);
    expect(draft.clips[2].inPoint).toBe(20);
    expect(draft.clips[2].outPoint).toBe(26);
    const c1 = draft.cues.find(c => c.id === "c1")!;
    expect(c1.start).toBe(1);
    expect(c1.end).toBe(2);
    const c2 = draft.cues.find(c => c.id === "c2")!;
    expect(c2.start).toBeCloseTo(8);
    expect(c2.end).toBeCloseTo(9);
    expect(c2.words![0].start).toBeCloseTo(8);
    const newCue = draft.cues.find(c => c.start >= 4 && c.start < 5);
    expect(newCue).toBeDefined();
    expect(newCue!.start).toBeCloseTo(4.5);
    const o1 = draft.overlays[0];
    expect(o1.start).toBe(0);
    expect(o1.end).toBe(3);
    const o2 = draft.overlays[1];
    expect(o2.start).toBeCloseTo(9);
    expect(o2.end).toBeCloseTo(11);
    const o3 = draft.overlays[2];
    expect(o3.start).toBe(2);
    expect(o3.end).toBeCloseTo(10);
    expect(draft.voiceovers[0].start).toBeCloseTo(10);
  });

  it("inserts two segments", () => {
    const draft = makeProject();
    const res = insertPiece(draft, {
      at: 4,
      segments: [{ start: 10, end: 12, pan: { x: 0.1, y: 0 } }, { start: 12, end: 13, pan: { x: 0.2, y: 0 } }],
      words: [{ text: "new", start: 10.5, end: 11 }],
    });
    expect(res).toHaveLength(2);
    expect(order(draft)).toEqual([[0, 4], [10, 12], [12, 13], [20, 26]]);
    expect(draft.clips[1].pan.x).toBeCloseTo(0.1);
    expect(draft.clips[2].pan.x).toBeCloseTo(0.2);
    expect(draft.cues.find(c => c.id === "c2")!.start).toBeCloseTo(8);
  });

  it("inserts at end", () => {
    const draft = makeProject();
    insertPiece(draft, { at: 10, segments: [{ start: 10, end: 13, pan: { x: 0, y: 0 } }], words: [] });
    expect(order(draft)).toEqual([[0, 4], [20, 26], [10, 13]]);
    expect(draft.cues.find(c => c.id === "c1")!.start).toBe(1);
    expect(draft.cues.find(c => c.id === "c2")!.start).toBe(5);
  });

  it("inserts inside clip A", () => {
    const draft = makeProject();
    insertPiece(draft, { at: 2, segments: [{ start: 10, end: 13, pan: { x: 0, y: 0 } }], words: [] });
    expect(order(draft)).toEqual([[0, 2], [10, 13], [2, 4], [20, 26]]);
    expect(draft.cues.find(c => c.id === "c1")!.start).toBe(1);
    expect(length(draft)).toBeCloseTo(13);
  });

  it("returns null on failure", () => {
    const cases = [
      { at: 4, segments: [], words: [] },
      { at: 4, segments: [{ start: 10, end: 10.05, pan: { x: 0, y: 0 } }], words: [] },
      { at: 50, segments: [{ start: 10, end: 13, pan: { x: 0, y: 0 } }], words: [] },
    ];
    for (const piece of cases) {
      const draft = makeProject();
      const before = structuredClone(draft);
      expect(insertPiece(draft, piece)).toBeNull();
      expect(draft).toEqual(before);
    }
  });

  it("no cues added if none existed", () => {
    const draft = makeProject();
    draft.cues = [];
    insertPiece(draft, { at: 4, segments: [{ start: 10, end: 13, pan: { x: 0, y: 0 } }], words: [{ text: "new", start: 10.5, end: 11 }] });
    expect(draft.cues).toHaveLength(0);
  });

  it("splits straddling cue", () => {
    const clipA = createClip({ assetId: "a1", name: "A", duration: 100, width: 1920, height: 1080, hasAudio: true });
    clipA.inPoint = 0;
    clipA.outPoint = 10;
    const clipB = createClip({ assetId: "a1", name: "B", duration: 100, width: 1920, height: 1080, hasAudio: true });
    clipB.inPoint = 20;
    clipB.outPoint = 30;
    const cues = [
      {
        id: "c1",
        start: 9.4,
        end: 10.8,
        text: "litter box. purified air",
        words: [
          { start: 9.4, end: 9.7, text: "litter" },
          { start: 9.7, end: 9.95, text: "box." },
          { start: 10.02, end: 10.4, text: "purified" },
          { start: 10.4, end: 10.8, text: "air" },
        ],
      },
    ];
    const draft = createProject({ clips: [clipA, clipB], overlays: [], cues, voiceovers: [] });
    insertPiece(draft, {
      at: 10,
      segments: [{ start: 10, end: 15, pan: { x: 0, y: 0 } }],
      words: [],
    });
    const beforeCue = draft.cues.find((c) => c.text === "litter box.");
    expect(beforeCue).toBeDefined();
    expect(beforeCue!.start).toBeCloseTo(9.4);
    expect(beforeCue!.end).toBeLessThanOrEqual(10);
    const afterCue = draft.cues.find((c) => c.text === "purified air");
    expect(afterCue).toBeDefined();
    expect(afterCue!.start).toBeCloseTo(15.02);
    expect(afterCue!.end).toBeCloseTo(15.8);
    expect(afterCue!.words![0].start).toBeCloseTo(15.02);
    expect(afterCue!.words![0].end).toBeCloseTo(15.4);
    expect(afterCue!.words![1].start).toBeCloseTo(15.4);
    expect(afterCue!.words![1].end).toBeCloseTo(15.8);
    expect(draft.cues.find((c) => c.text === "litter box. purified air")).toBeUndefined();
  });

  it("maps captions through segments with gaps and clamps to piece end", () => {
    const clipA = createClip({ assetId: "a1", name: "A", duration: 100, width: 1920, height: 1080, hasAudio: true });
    clipA.inPoint = 0;
    clipA.outPoint = 10;
    const clipB = createClip({ assetId: "a1", name: "B", duration: 100, width: 1920, height: 1080, hasAudio: true });
    clipB.inPoint = 20;
    clipB.outPoint = 30;
    const cues = [
      { id: "c1", start: 1, end: 2, text: "hello", words: [{ start: 1, end: 2, text: "hello" }] },
    ];
    const draft = createProject({ clips: [clipA, clipB], overlays: [], cues, voiceovers: [] });
    insertPiece(draft, {
      at: 10,
      segments: [
        { start: 50, end: 52, pan: { x: 0, y: 0 } },
        { start: 52.05, end: 54, pan: { x: 0, y: 0 } },
      ],
      words: [
        { text: "one", start: 50.2, end: 50.6 },
        { text: "two", start: 51.9, end: 52.03 },
        { text: "three", start: 52.02, end: 52.4 },
        { text: "four", start: 53.7, end: 54.3 },
        { text: "five", start: 54.1, end: 54.5 },
      ],
    });
    const newCues = draft.cues.filter((c) => c.start >= 10 && c.start < 13.95);
    for (const c of newCues) {
      expect(c.end).toBeLessThanOrEqual(13.95 + 0.001);
    }
    expect(newCues.some((c) => c.text.includes("five"))).toBe(false);
    const texts = newCues.map((c) => c.text).join(" ");
    expect(texts).toContain("one");
    expect(texts).toContain("two");
    expect(texts).toContain("three");
    expect(texts).toContain("four");
    const idxOne = texts.indexOf("one");
    const idxTwo = texts.indexOf("two");
    const idxThree = texts.indexOf("three");
    const idxFour = texts.indexOf("four");
    expect(idxOne).toBeLessThan(idxTwo);
    expect(idxTwo).toBeLessThan(idxThree);
    expect(idxThree).toBeLessThan(idxFour);
  });
});

function makeFadeProject() {
  const p = createClip({ assetId: "a1", name: "P", duration: 100, width: 1920, height: 1080, hasAudio: true });
  p.inPoint = 0;
  p.outPoint = 30.13;
  const a = createClip({ assetId: "a1", name: "A", duration: 100, width: 1920, height: 1080, hasAudio: true });
  a.inPoint = 46.74;
  a.outPoint = 49.8;
  a.transition = { type: "fade", duration: 0.5 };
  const b = createClip({ assetId: "a1", name: "B", duration: 100, width: 1920, height: 1080, hasAudio: true });
  b.inPoint = 83.59;
  b.outPoint = 85.28;
  b.transition = { type: "fade", duration: 0.5 };
  const e = createClip({ assetId: "a1", name: "E", duration: 100, width: 1920, height: 1080, hasAudio: true });
  e.inPoint = 10;
  e.outPoint = 13;
  const cues = [
    {
      id: "c-a",
      start: 32.63,
      end: 33.05,
      text: "three cats.",
      words: [
        { start: 32.63, end: 32.84, text: "three" },
        { start: 32.84, end: 33.05, text: "cats." },
      ],
    },
    {
      id: "c-b1",
      start: 33.05,
      end: 34.08,
      text: "It's like saved my",
      words: [
        { start: 33.05, end: 33.25, text: "It's" },
        { start: 33.25, end: 33.5, text: "like" },
        { start: 33.5, end: 33.8, text: "saved" },
        { start: 33.8, end: 34.08, text: "my" },
      ],
    },
    {
      id: "c-b2",
      start: 34.08,
      end: 34.38,
      text: "life.",
      words: [{ start: 34.08, end: 34.38, text: "life." }],
    },
  ];
  return createProject({ clips: [p, a, b, e], overlays: [], cues, voiceovers: [] });
}

const FADE_PIECE = {
  segments: [{ start: 81.35, end: 83.16, pan: { x: 0, y: 0 } }],
  words: [
    { text: "So", start: 81.5, end: 81.66 },
    { text: "I'm", start: 81.66, end: 82.18 },
    { text: "a", start: 82.18, end: 82.34 },
    { text: "big", start: 82.34, end: 82.66 },
    { text: "fan.", start: 82.66, end: 83.42 },
  ],
};

describe("insertPiece at a fade", () => {
  it("inserts between A and B without splitting B or dropping the fade", () => {
    const draft = makeFadeProject();
    const res = insertPiece(draft, { at: 33.05, ...FADE_PIECE });
    expect(res).toHaveLength(1);
    expect(draft.clips).toHaveLength(5);

    const a = draft.clips.find((c) => c.name === "A" && Math.abs(c.inPoint - 46.74) < 0.001)!;
    expect(a.transition).toEqual({ type: "fade", duration: 0.5 });
    const added = draft.clips.find((c) => Math.abs(c.inPoint - 81.35) < 0.001 && Math.abs(c.outPoint - 83.16) < 0.001)!;
    expect(added).toBeDefined();
    expect(added.transition).toEqual({ type: "fade", duration: 0.5 });
    const aIndex = draft.clips.indexOf(a);
    const newIndex = draft.clips.indexOf(added);
    const bClips = draft.clips.filter((c) => c.name === "B");
    expect(bClips).toHaveLength(1);
    expect(newIndex).toBe(aIndex + 1);
    expect(draft.clips.indexOf(bClips[0])).toBe(newIndex + 1);
    expect(bClips[0].inPoint).toBeCloseTo(83.59, 2);
    expect(bClips[0].outPoint).toBeCloseTo(85.28, 2);
    const bLayout = layoutClips(draft.clips).find((l) => l.clip.name === "B")!;
    expect(bLayout.start).toBeCloseTo(34.0, 2);

    expect(draft.cues.find((c) => c.text === "It's like")).toBeUndefined();
    const b1 = draft.cues.find((c) => c.text === "It's like saved my")!;
    expect(b1).toBeDefined();
    expect(b1.start).toBeCloseTo(34.36, 2);
    expect(b1.end).toBeCloseTo(35.39, 2);
    const b2 = draft.cues.find((c) => c.text === "life.")!;
    expect(b2.start).toBeCloseTo(35.39, 2);
    expect(b2.end).toBeCloseTo(35.69, 2);
    const aCue = draft.cues.find((c) => c.text === "three cats.")!;
    expect(aCue).toBeDefined();
    expect(aCue.start).toBeCloseTo(32.63, 2);
    expect(aCue.end).toBeLessThanOrEqual(33.05 + 0.001);

    const pieceCues = draft.cues.filter((c) => c.text.includes("So I'm") || c.text.includes("fan."));
    expect(pieceCues.length).toBeGreaterThan(0);
    expect(pieceCues.map((c) => c.text).join(" ")).toContain("So I'm a big");
    expect(pieceCues.map((c) => c.text).join(" ")).toContain("fan.");
    for (const c of pieceCues) {
      expect(c.start).toBeGreaterThanOrEqual(32.69 - 0.001);
      expect(c.end).toBeLessThanOrEqual(34.5 + 0.001);
    }

    const sorted = [...draft.cues].sort((x, y) => x.start - y.start);
    for (let i = 0; i < sorted.length - 1; i++) {
      expect(sorted[i].end).toBeLessThanOrEqual(sorted[i + 1].start + 1e-6);
    }
  });

  it("behaves the same when inserting at B's timeline start", () => {
    const draft = makeFadeProject();
    const res = insertPiece(draft, { at: 32.69, ...FADE_PIECE });
    expect(res).toHaveLength(1);
    expect(draft.clips).toHaveLength(5);
    const a = draft.clips.find((c) => c.name === "A" && Math.abs(c.inPoint - 46.74) < 0.001)!;
    expect(a.transition).toEqual({ type: "fade", duration: 0.5 });
    const added = draft.clips.find((c) => Math.abs(c.inPoint - 81.35) < 0.001 && Math.abs(c.outPoint - 83.16) < 0.001)!;
    expect(added.transition).toEqual({ type: "fade", duration: 0.5 });
    const bClips = draft.clips.filter((c) => c.name === "B");
    expect(bClips).toHaveLength(1);
    const bLayout = layoutClips(draft.clips).find((l) => l.clip.name === "B")!;
    expect(bLayout.start).toBeCloseTo(34.0, 2);
    expect(draft.cues.find((c) => c.text === "It's like")).toBeUndefined();
    expect(draft.cues.find((c) => c.text === "It's like saved my")!.start).toBeCloseTo(34.36, 2);
    const sorted = [...draft.cues].sort((x, y) => x.start - y.start);
    for (let i = 0; i < sorted.length - 1; i++) {
      expect(sorted[i].end).toBeLessThanOrEqual(sorted[i + 1].start + 1e-6);
    }
  });

  it("leaves a middle-of-clip insertion away from a fade as before", () => {
    const draft = makeFadeProject();
    const res = insertPiece(draft, {
      at: 10,
      segments: [{ start: 81.35, end: 83.16, pan: { x: 0, y: 0 } }],
      words: [
        { text: "So", start: 81.5, end: 81.66 },
        { text: "I'm", start: 81.66, end: 82.18 },
      ],
    });
    expect(res).toHaveLength(1);
    expect(draft.clips).toHaveLength(6);
    const layouts = layoutClips(draft.clips);
    const pairs = layouts.map((l) => [l.clip.inPoint, l.clip.outPoint]);
    expect(pairs).toHaveLength(6);
    expect(pairs[0][0]).toBeCloseTo(0);
    expect(pairs[0][1]).toBeCloseTo(10);
    expect(pairs[1][0]).toBeCloseTo(81.35);
    expect(pairs[1][1]).toBeCloseTo(83.16);
    expect(pairs[2][0]).toBeCloseTo(10);
    expect(pairs[2][1]).toBeCloseTo(30.13);
    expect(pairs[3][0]).toBeCloseTo(46.74);
    expect(pairs[3][1]).toBeCloseTo(49.8);
    expect(pairs[4][0]).toBeCloseTo(83.59);
    expect(pairs[4][1]).toBeCloseTo(85.28);
    expect(pairs[5][0]).toBeCloseTo(10);
    expect(pairs[5][1]).toBeCloseTo(13);
    expect(draft.clips[1].transition.type).toBe("none");
    expect(draft.clips[3].transition).toEqual({ type: "fade", duration: 0.5 });
    const cats = draft.cues.find((c) => c.text === "three cats.")!;
    expect(cats.start).toBeCloseTo(34.44);
    expect(cats.end).toBeCloseTo(34.86);
    const b1 = draft.cues.find((c) => c.text === "It's like saved my")!;
    expect(b1.start).toBeCloseTo(34.86);
    expect(b1.end).toBeCloseTo(35.89);
    const newCue = draft.cues.find((c) => c.text === "So I'm")!;
    expect(newCue).toBeDefined();
    expect(newCue.start).toBeCloseTo(10.15);
  });
});

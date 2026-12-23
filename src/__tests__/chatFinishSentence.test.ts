import { describe, it, expect } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import { mendTargets, listenWindows, wordsToSource } from "@/lib/chat/finishSentence";

describe("mendTargets", () => {
  const p = createProject({ name: "t" });
  const clipA = createClip({ assetId: "a", name: "A", duration: 100, width: 1920, height: 1080, hasAudio: true });
  clipA.id = "A";
  clipA.inPoint = 4;
  clipA.outPoint = 11;
  
  const clipB = createClip({ assetId: "a", name: "B", duration: 100, width: 1920, height: 1080, hasAudio: true });
  clipB.id = "B";
  clipB.inPoint = 24;
  clipB.outPoint = 29;
  
  p.clips = [clipA, clipB];

  it("returns start target for time near 0", () => {
    const res = mendTargets(p, 0.4);
    expect(res).toEqual([{ assetId: "a", side: "start", source: 4 }]);
  });

  it("returns end/start targets for time near join", () => {
    const res = mendTargets(p, 7.5);
    expect(res).toEqual([
      { assetId: "a", side: "end", source: 11 },
      { assetId: "a", side: "start", source: 24 },
    ]);
  });

  it("returns end target for time near end", () => {
    const res = mendTargets(p, 11.9);
    expect(res).toEqual([{ assetId: "a", side: "end", source: 29 }]);
  });

  it("refuses if no cut is near", () => {
    const res = mendTargets(p, 3.6);
    expect(res).toEqual({ refused: "No cut is near that time." });
  });

  it("refuses empty project", () => {
    const empty = createProject({ name: "empty" });
    const res = mendTargets(empty, 0);
    expect(res).toEqual({ refused: "There is no video to mend." });
  });

  it("returns multiple targets for close joins", () => {
    const p2 = createProject({ name: "t2" });
    const cA = createClip({ assetId: "a", name: "A", duration: 10, width: 1920, height: 1080, hasAudio: true });
    cA.id = "A";
    cA.inPoint = 0;
    cA.outPoint = 10;

    const cB = createClip({ assetId: "a", name: "B", duration: 1, width: 1920, height: 1080, hasAudio: true });
    cB.id = "B";
    cB.inPoint = 20;
    cB.outPoint = 21;

    const cC = createClip({ assetId: "a", name: "C", duration: 10, width: 1920, height: 1080, hasAudio: true });
    cC.id = "C";
    cC.inPoint = 30;
    cC.outPoint = 40;

    p2.clips = [cA, cB, cC];

    const res1 = mendTargets(p2, 10.2);
    expect(res1).toEqual([
      { assetId: "a", side: "end", source: 10 },
      { assetId: "a", side: "start", source: 20 },
      { assetId: "a", side: "end", source: 21 },
      { assetId: "a", side: "start", source: 30 },
    ]);

    const res2 = mendTargets(p2, 10.9);
    expect(res2).toEqual([
      { assetId: "a", side: "end", source: 21 },
      { assetId: "a", side: "start", source: 30 },
      { assetId: "a", side: "end", source: 10 },
      { assetId: "a", side: "start", source: 20 },
    ]);
  });

  it("returns only nearest join if others are far", () => {
    const p3 = createProject({ name: "t3" });
    const cA = createClip({ assetId: "a", name: "A", duration: 10, width: 1920, height: 1080, hasAudio: true });
    cA.id = "A";
    cA.inPoint = 0;
    cA.outPoint = 10;

    const cB = createClip({ assetId: "a", name: "B", duration: 5, width: 1920, height: 1080, hasAudio: true });
    cB.id = "B";
    cB.inPoint = 20;
    cB.outPoint = 25;

    const cC = createClip({ assetId: "a", name: "C", duration: 10, width: 1920, height: 1080, hasAudio: true });
    cC.id = "C";
    cC.inPoint = 30;
    cC.outPoint = 40;

    p3.clips = [cA, cB, cC];

    const res = mendTargets(p3, 10.2);
    expect(res).toEqual([
      { assetId: "a", side: "end", source: 10 },
      { assetId: "a", side: "start", source: 20 },
    ]);
  });
});

describe("listenWindows", () => {
  const p = createProject({ name: "t" });
  const clipA = createClip({ assetId: "a", name: "A", duration: 100, width: 1920, height: 1080, hasAudio: true });
  clipA.id = "A";
  clipA.inPoint = 4;
  clipA.outPoint = 11;
  
  const clipB = createClip({ assetId: "a", name: "B", duration: 100, width: 1920, height: 1080, hasAudio: true });
  clipB.id = "B";
  clipB.inPoint = 24;
  clipB.outPoint = 29;
  
  p.clips = [clipA, clipB];

  it("creates a window with correct bounds and id", () => {
    const targets = [{ assetId: "a", side: "start" as const, source: 4 }];
    const windows = listenWindows(p, targets, 5);
    expect(windows.length).toBe(1);
    expect(windows[0].id).toBe("listen_0");
    expect(windows[0].inPoint).toBe(0);
    expect(windows[0].outPoint).toBe(9);
    expect(windows[0].speed).toBe(1);
  });

  it("merges overlapping windows", () => {
    const targets = [
      { assetId: "a", side: "end" as const, source: 11 },
      { assetId: "a", side: "start" as const, source: 24 },
    ];
    const windows = listenWindows(p, targets, 10);
    expect(windows.length).toBe(1);
    expect(windows[0].inPoint).toBe(1);
    expect(windows[0].outPoint).toBe(34);
  });

  it("does not merge non-overlapping windows", () => {
    const targets = [
      { assetId: "a", side: "end" as const, source: 11 },
      { assetId: "a", side: "start" as const, source: 24 },
    ];
    const windows = listenWindows(p, targets, 3);
    expect(windows.length).toBe(2);
    expect(windows[0].inPoint).toBe(8);
    expect(windows[0].outPoint).toBe(14);
    expect(windows[1].inPoint).toBe(21);
    expect(windows[1].outPoint).toBe(27);
  });

  it("does not change the project", () => {
    const targets = [{ assetId: "a", side: "start" as const, source: 4 }];
    listenWindows(p, targets, 5);
    expect(p.clips[0].inPoint).toBe(4);
    expect(p.clips[0].outPoint).toBe(11);
  });
});

describe("wordsToSource", () => {
  it("converts word times to source times", () => {
    const w1 = createClip({ assetId: "a", name: "w1", duration: 100, width: 1920, height: 1080, hasAudio: true });
    w1.id = "w1";
    w1.inPoint = 0;
    w1.outPoint = 14;

    const w2 = createClip({ assetId: "a", name: "w2", duration: 200, width: 1920, height: 1080, hasAudio: true });
    w2.id = "w2";
    w2.inPoint = 91;
    w2.outPoint = 111;

    const windows = [w1, w2];
    
    const cues = [
      {
        id: "c1",
        text: "hello",
        start: 15.0,
        end: 15.4,
        words: [
          { text: "hello", start: 15.0, end: 15.4 },
        ],
      },
    ];

    const result = wordsToSource(windows, cues);
    expect(result.length).toBe(1);
    expect(result[0].assetId).toBe("a");
    expect(result[0].words.length).toBe(1);
    expect(result[0].words[0].start).toBeCloseTo(92.0);
    expect(result[0].words[0].end).toBeCloseTo(92.4);
  });
});

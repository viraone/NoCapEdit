import { describe, it, expect } from "vitest";
import { createProject, createClip, createTextOverlay, type WordTiming } from "@/lib/models/project";
import { mendProject } from "@/lib/chat/mendProject";
import type { MendTarget } from "@/lib/chat/finishSentence";

function W(text: string, start: number, end: number): WordTiming {
  return { text, start, end };
}

describe("mendProject", () => {
  it("Join: extends start of R to close gap", () => {
    const p = createProject({ name: "t" });
    const L = { ...createClip({ assetId: "a", name: "L", duration: 120, width: 1920, height: 1080, hasAudio: true }), id: "L", inPoint: 90, outPoint: 101 };
    const R = { ...createClip({ assetId: "a", name: "R", duration: 120, width: 1920, height: 1080, hasAudio: true }), id: "R", inPoint: 102, outPoint: 112 };
    p.clips = [L, R];
    
    p.cues = [{
      id: "c1",
      start: 11.0,
      end: 11.5,
      text: "Purrified",
      words: [W("Purrified", 11.0, 11.5)]
    }];

    const heard = [{
      assetId: "a",
      words: [
        W("As", 100.2, 100.4),
        W("you", 100.4, 100.5),
        W("can", 100.5, 100.7),
        W("see,", 100.7, 101.0),
        W("it", 101.1, 101.3),
        W("took", 101.3, 101.6),
        W("the", 101.6, 101.9),
        W("Purrified", 102.0, 102.5)
      ]
    }];

    const targets: MendTarget[] = [
      { assetId: "a", side: "end", source: 101 },
      { assetId: "a", side: "start", source: 102 }
    ];

    const result = mendProject(p, targets, heard);

    expect(R.inPoint).toBeCloseTo(101, 1);
    expect(L.inPoint).toBe(90);
    expect(L.outPoint).toBe(101);
    expect(result.moved).toHaveLength(1);
    expect(result.moved[0].side).toBe("start");
    expect(result.moved[0].seconds).toBeCloseTo(1, 1);
    
    const c1 = p.cues.find(c => c.id === "c1");
    expect(c1).toBeDefined();
    expect(c1!.start).toBeCloseTo(12.0, 1);
    
    expect(result.cuesAdded).toBeGreaterThanOrEqual(1);
    const addedCues = p.cues.filter(c => c.id !== "c1");
    const addedText = addedCues.map(c => c.text).join(" ");
    expect(addedText).toBe("it took the");
    
    const itWord = addedCues.flatMap(c => c.words || []).find(w => w.text === "it");
    expect(itWord).toBeDefined();
    expect(itWord!.start).toBeCloseTo(11.1, 1);
  });

  it("Start: extends start of clip to sentence start", () => {
    const p = createProject({ name: "t" });
    const clip = { ...createClip({ assetId: "a", name: "C", duration: 120, width: 1920, height: 1080, hasAudio: true }), id: "C", inPoint: 4, outPoint: 11 };
    p.clips = [clip];
    p.cues = [];

    const heard = [{
      assetId: "a",
      words: [
        W("production.", 0.2, 0.8),
        W("This", 1.0, 1.2),
        W("is", 1.2, 1.3),
        W("a", 1.3, 1.4),
        W("test", 1.4, 1.8),
        W("of", 1.8, 2.0),
        W("the", 2.0, 2.1),
        W("ability", 2.1, 2.6),
        W("of", 2.6, 2.7),
        W("the", 2.7, 2.8),
        W("Purrified", 2.8, 3.3),
        W("Air", 3.3, 3.5),
        W("Pet", 3.5, 3.9),
        W("Odor", 4.0, 4.3),
        W("Air", 4.3, 4.7),
        W("Filter", 4.7, 5.0),
        W("to", 5.0, 5.2),
        W("remove", 5.2, 5.6),
        W("odor.", 5.6, 6.0)
      ]
    }];

    const targets: MendTarget[] = [
      { assetId: "a", side: "start", source: 4 }
    ];

    const result = mendProject(p, targets, heard);

    expect(clip.inPoint).toBeCloseTo(0.9, 1);
    expect(clip.outPoint).toBe(11);
    
    expect(result.cuesAdded).toBeGreaterThanOrEqual(1);
    const addedCues = p.cues;
    const addedText = addedCues.map(c => c.text).join(" ");
    expect(addedText.startsWith("This is a test")).toBe(true);
    
    const allWords = addedCues.flatMap(c => c.words || []);
    expect(allWords.some(w => w.text.includes("Odor"))).toBe(false);
  });

  it("Start: keeps a hook overlay at the start when the first piece grows earlier", () => {
    const p = createProject({ name: "t" });
    const clip = { ...createClip({ assetId: "a", name: "C", duration: 120, width: 1920, height: 1080, hasAudio: true }), id: "C", inPoint: 4, outPoint: 11 };
    p.clips = [clip];
    p.overlays = [createTextOverlay("banner", 0, 4), createTextOverlay("banner", 5, 6)];
    p.cues = [];

    const heard = [{
      assetId: "a",
      words: [
        W("production.", 0.2, 0.8),
        W("This", 1.0, 1.2),
        W("is", 1.2, 1.3),
        W("a", 1.3, 1.4),
        W("test", 1.4, 1.8),
        W("of", 1.8, 2.0),
        W("the", 2.0, 2.1),
        W("ability", 2.1, 2.6),
        W("of", 2.6, 2.7),
        W("the", 2.7, 2.8),
        W("Purrified", 2.8, 3.3),
        W("Air", 3.3, 3.5),
        W("Pet", 3.5, 3.9),
        W("Odor", 4.0, 4.3),
        W("Air", 4.3, 4.7),
        W("Filter", 4.7, 5.0),
        W("to", 5.0, 5.2),
        W("remove", 5.2, 5.6),
        W("odor.", 5.6, 6.0)
      ]
    }];

    const targets: MendTarget[] = [
      { assetId: "a", side: "start", source: 4 }
    ];

    const result = mendProject(p, targets, heard);

    expect(clip.inPoint).toBeCloseTo(0.9, 1);
    expect(result.moved).toHaveLength(1);
    expect(p.overlays[0].start).toBeCloseTo(0);
    expect(p.overlays[0].end).toBeCloseTo(4);
    expect(p.overlays[1].start).toBeCloseTo(5 + result.moved[0].seconds, 1);
  });

  it("End: extends end of clip to sentence end", () => {
    const p = createProject({ name: "t" });
    const clip = { ...createClip({ assetId: "a", name: "C", duration: 117.5, width: 1920, height: 1080, hasAudio: true }), id: "C", inPoint: 102, outPoint: 114 };
    p.clips = [clip];
    p.cues = [];

    const heard = [{
      assetId: "a",
      words: [
        W("Thanks", 112.0, 112.3),
        W("for", 112.3, 112.5),
        W("watching.", 112.5, 113.0),
        W("This", 113.1, 113.3),
        W("has", 113.3, 113.5),
        W("been", 113.5, 113.7),
        W("a", 113.7, 113.9),
        W("Purrified", 114.1, 114.6),
        W("Air", 114.6, 114.9),
        W("production.", 114.9, 115.6)
      ]
    }];

    const targets: MendTarget[] = [
      { assetId: "a", side: "end", source: 114 }
    ];

    const result = mendProject(p, targets, heard);

    expect(clip.outPoint).toBeCloseTo(115.8, 1);
    
    expect(result.cuesAdded).toBeGreaterThanOrEqual(1);
    const addedCues = p.cues;
    const addedText = addedCues.map(c => c.text).join(" ");
    expect(addedText).toBe("Purrified Air production.");
  });

  it("Limit: does not move if sentence start is too far", () => {
    const p = createProject({ name: "t" });
    const clip = { ...createClip({ assetId: "a", name: "C", duration: 120, width: 1920, height: 1080, hasAudio: true }), id: "C", inPoint: 14, outPoint: 21 };
    p.clips = [clip];
    p.cues = [];

    const heard = [{
      assetId: "a",
      words: [
        W("production.", 0.2, 0.8),
        W("This", 1.0, 1.2),
        W("is", 1.2, 1.3),
        W("a", 1.3, 1.4),
        W("test", 1.4, 1.8),
        W("of", 1.8, 2.0),
        W("the", 2.0, 2.1),
        W("ability", 2.1, 2.6),
        W("of", 2.6, 2.7),
        W("the", 2.7, 2.8),
        W("Purrified", 2.8, 3.3),
        W("Air", 3.3, 3.5),
        W("Pet", 3.5, 3.9),
        W("Odor", 4.0, 4.3),
        W("Air", 4.3, 4.7),
        W("Filter", 4.7, 5.0),
        W("to", 5.0, 5.2),
        W("remove", 5.2, 5.6),
        W("odor.", 5.6, 6.0)
      ]
    }];

    const targets: MendTarget[] = [
      { assetId: "a", side: "start", source: 14 }
    ];

    const result = mendProject(p, targets, heard);

    expect(clip.inPoint).toBe(14);
    expect(result.notes.some(n => n.includes("No sentence starts within 8 seconds"))).toBe(true);
  });

  it("Join: restores words in gap for second pair only", () => {
    const p = createProject({ name: "t" });
    const A = { ...createClip({ assetId: "a", name: "A", duration: 200, width: 1920, height: 1080, hasAudio: true }), id: "A", inPoint: 90, outPoint: 99.8 };
    const B = { ...createClip({ assetId: "a", name: "B", duration: 200, width: 1920, height: 1080, hasAudio: true }), id: "B", inPoint: 100.1, outPoint: 101 };
    const C = { ...createClip({ assetId: "a", name: "C", duration: 200, width: 1920, height: 1080, hasAudio: true }), id: "C", inPoint: 102, outPoint: 112 };
    p.clips = [A, B, C];
    p.cues = [];

    const heard = [{
      assetId: "a",
      words: [
        W("see,", 100.6, 100.9),
        W("it", 101.1, 101.3),
        W("took", 101.3, 101.6),
        W("the", 101.6, 101.9),
        W("filter", 102.0, 102.4)
      ]
    }];

    const targets: MendTarget[] = [
      { assetId: "a", side: "end", source: 99.8 },
      { assetId: "a", side: "start", source: 100.1 },
      { assetId: "a", side: "end", source: 101 },
      { assetId: "a", side: "start", source: 102 }
    ];

    const result = mendProject(p, targets, heard);

    expect(C.inPoint).toBeCloseTo(101, 1);
    expect(B.inPoint).toBeCloseTo(100.1, 1);
    expect(result.moved).toHaveLength(1);
    expect(result.cuesAdded).toBeGreaterThanOrEqual(1);
    const addedCues = p.cues;
    const addedText = addedCues.map(c => c.text).join(" ");
    expect(addedText).toContain("it took the");
  });

  it("Join: pause cut with no words in gap does nothing", () => {
    const p = createProject({ name: "t" });
    const A = { ...createClip({ assetId: "a", name: "A", duration: 200, width: 1920, height: 1080, hasAudio: true }), id: "A", inPoint: 90, outPoint: 99.8 };
    const B = { ...createClip({ assetId: "a", name: "B", duration: 200, width: 1920, height: 1080, hasAudio: true }), id: "B", inPoint: 100.1, outPoint: 101 };
    const C = { ...createClip({ assetId: "a", name: "C", duration: 200, width: 1920, height: 1080, hasAudio: true }), id: "C", inPoint: 102, outPoint: 112 };
    p.clips = [A, B, C];
    p.cues = [];

    const heard = [{
      assetId: "a",
      words: [
        W("hello", 95.0, 95.5),
        W("world", 105.0, 105.5)
      ]
    }];

    const targets: MendTarget[] = [
      { assetId: "a", side: "end", source: 99.8 },
      { assetId: "a", side: "start", source: 100.1 },
      { assetId: "a", side: "end", source: 101 },
      { assetId: "a", side: "start", source: 102 }
    ];

    const result = mendProject(p, targets, heard);

    expect(C.inPoint).toBeCloseTo(102, 1);
    expect(B.inPoint).toBeCloseTo(100.1, 1);
    expect(result.moved).toHaveLength(0);
  });

  it("Spell: writes restored words the way the producer asked", () => {
    const p = createProject({ name: "t" });
    const clip = { ...createClip({ assetId: "a", name: "C", duration: 130, width: 1920, height: 1080, hasAudio: true }), id: "C", inPoint: 100, outPoint: 110 };
    p.clips = [clip];
    p.cues = [];

    const heard = [{
      assetId: "a",
      words: [
        W("This", 108, 108.4),
        W("has", 108.4, 108.8),
        W("been", 108.8, 109.5),
        W("a", 109.6, 109.9),
        W("Purified", 110.1, 110.6),
        W("Air", 110.6, 110.9),
        W("production.", 110.9, 111.6),
        W("Next", 113.6, 114)
      ]
    }];

    const targets: MendTarget[] = [
      { assetId: "a", side: "end", source: 110 }
    ];

    const result = mendProject(p, targets, heard, { spell: [{ from: "purified", to: "Purrified" }] });

    expect(clip.outPoint).toBeGreaterThan(111.6);
    expect(result.cuesAdded).toBeGreaterThanOrEqual(1);
    const allText = p.cues.map(c => c.text).join(" ");
    expect(allText).toContain("Purrified Air production.");
    const allWords = p.cues.flatMap(c => c.words || []);
    expect(allWords.some(w => w.text === "Purified")).toBe(false);
  });

  it("Tidy: trims an edge caption and merges a one-word caption into the restored sentence", () => {
    const p = createProject({ name: "t" });
    const clip = { ...createClip({ assetId: "a", name: "C", duration: 130, width: 1920, height: 1080, hasAudio: true }), id: "C", inPoint: 100, outPoint: 110 };
    p.clips = [clip];
    p.cues = [
      { id: "c1", start: 8, end: 9.6, text: "This has been", words: [W("This", 8, 8.4), W("has", 8.4, 8.8), W("been", 8.8, 9.5)] },
      { id: "c2", start: 9.6, end: 10.25, text: "a", words: [W("a", 9.6, 9.9)] }
    ];

    const heard = [{
      assetId: "a",
      words: [
        W("This", 108, 108.4),
        W("has", 108.4, 108.8),
        W("been", 108.8, 109.5),
        W("a", 109.6, 109.9),
        W("Purified", 110.1, 110.6),
        W("Air", 110.6, 110.9),
        W("production.", 110.9, 111.6),
        W("Next", 113.6, 114)
      ]
    }];

    const targets: MendTarget[] = [
      { assetId: "a", side: "end", source: 110 }
    ];

    const result = mendProject(p, targets, heard);

    expect(clip.outPoint).toBeGreaterThan(111.6);
    expect(result.cuesAdded).toBeGreaterThanOrEqual(1);
    const sorted = [...p.cues].sort((a, b) => a.start - b.start);
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i].start).toBeGreaterThanOrEqual(sorted[i - 1].end - 0.001);
    }
    expect(p.cues.some(c => c.text === "a")).toBe(false);
    expect(p.cues.some(c => c.text.startsWith("a ") && c.text.includes("production."))).toBe(true);
    const c1 = p.cues.find(c => c.id === "c1");
    expect(c1).toBeDefined();
    expect(c1!.text).toBe("This has been");
  });
});

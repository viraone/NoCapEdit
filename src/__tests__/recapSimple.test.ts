import { describe, it, expect } from "vitest";
import { oneLengthEach, fitTo, totalSeconds } from "@/lib/recap/simple";
import type { MomentEdit } from "@/lib/recap/momentEdits";
import type { Cue } from "@/lib/recap/trailerRanges";

describe("simple", () => {
  const laughs = [
    { id: "a", start: 0, end: 10 },
    { id: "b", start: 10, end: 20 },
  ];
  const cues: Cue[] = [];
  const duration = 30;

  it("oneLengthEach keeps a given cut with length 0", () => {
    const edits: Record<string, MomentEdit> = {
      a: { pieces: [{ start: 1, end: 2 }] },
    };
    const setAside: Record<string, string> = {};
    const kept = ["a"];
    
    const result = oneLengthEach(laughs, kept, edits, setAside, cues, duration, 0, 0, null);
    
    expect(result.a).toEqual({ pieces: [{ start: 1, end: 2 }] });
  });

  it("oneLengthEach with a set-aside cut and length 15 results in shorter than old cut", () => {
    const oldCut: MomentEdit = { pieces: [{ start: 0, end: 10 }] };
    const edits: Record<string, MomentEdit> = {
      a: oldCut,
    };
    // Set aside the cut for 'a'
    const setAside: Record<string, string> = {
      a: JSON.stringify(oldCut.pieces),
    };
    
    // Length 15, extra 0. Available = 15. Min moment 3.
    // fitMoments will likely trim the default edit (0-10) to fit 15s? 
    // Actually, if set aside, activeCuts returns {}. 
    // fitMoments uses defaultEdit for 'a' (0-10). 
    // Target 15. Available 15. 
    // It might keep it or trim it. 
    // The spec says "result is shorter than the old cut". 
    // If the old cut was 10s, and we fit to 15s total with 1 moment, it might stay 10s or be trimmed if logic dictates.
    // Let's assume defaultEdit for 0-10 is 0-10. 
    // If we fit to 15s, and have 1 moment, it fits. 
    // But if we have multiple moments, it trims.
    // Let's add a second moment to force trimming.
    const kept2 = ["a", "b"];
    const result = oneLengthEach(laughs, kept2, edits, setAside, cues, duration, 15, 0, null);
    
    // 'a' was set aside, so it uses defaultEdit (0-10).
    // 'b' uses defaultEdit (10-20).
    // Total 20s. Target 15s.
    // It should trim.
    const lenA = result.a.pieces.reduce((s, p) => s + (p.end - p.start), 0);
    expect(lenA).toBeLessThan(10);
  });

  it("fitTo gives every kept id an edit", () => {
    const kept = ["a", "b"];
    const result = fitTo(laughs, kept, cues, duration, 5, 0, null);
    
    expect(result.edits.a).toBeDefined();
    expect(result.edits.b).toBeDefined();
  });

  it("totalSeconds sums lengths", () => {
    const edits: Record<string, MomentEdit> = {
      a: { pieces: [{ start: 0, end: 5 }] },
      b: { pieces: [{ start: 0, end: 3 }, { start: 10, end: 12 }] },
    };
    const kept = ["a", "b"];
    expect(totalSeconds(kept, edits)).toBe(5 + 3 + 2);
  });
});

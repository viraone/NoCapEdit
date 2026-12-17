import { describe, expect, it } from "vitest";
import { leftoverShots } from "@/lib/coach/leftovers";

describe("leftoverShots", () => {
  it("1: joins sentences into one shot", () => {
    const words = [
      { text: "Hello", start: 0, end: 0.5 },
      { text: "world.", start: 0.6, end: 1.2 },
      { text: "Next", start: 1.3, end: 1.8 },
      { text: "sentence.", start: 1.9, end: 2.5 },
    ];
    const shots = leftoverShots(words, [], 2.5);
    expect(shots).toHaveLength(1);
    expect(shots[0].text).toBe("Hello world. Next sentence.");
    expect(shots[0].start).toBe(0);
    expect(shots[0].end).toBe(2.5);
  });

  it("2: used word splits shots", () => {
    const words = [
      { text: "Alpha.", start: 0, end: 1 },
      { text: "Beta", start: 1.2, end: 2.2 },
      { text: "Gamma.", start: 2.4, end: 3.4 },
    ];
    const shots = leftoverShots(words, [{ inPoint: 1.3, outPoint: 2.0 }], 3.4);
    expect(shots).toHaveLength(2);
    expect(shots[0].text).toBe("Alpha.");
    expect(shots[1].text).toBe("Gamma.");
  });

  it("3: silent shot after last word", () => {
    const words = [{ text: "Hi.", start: 0, end: 1 }];
    const shots = leftoverShots(words, [], 10);
    expect(shots).toHaveLength(2);
    expect(shots[1].text).toBe("");
    expect(shots[1].end - shots[1].start).toBeCloseTo(4);
  });

  it("4: silent gap overlapping used range is dropped", () => {
    const words = [
      { text: "A.", start: 0, end: 1 },
      { text: "B.", start: 5, end: 6 },
    ];
    const shots = leftoverShots(words, [{ inPoint: 1.5, outPoint: 4.5 }], 6);
    expect(shots.some((s) => s.text === "")).toBe(false);
  });

  it("5: ids are sequential in start order", () => {
    const words = [
      { text: "Early.", start: 0, end: 1 },
      { text: "Late.", start: 9, end: 10 },
    ];
    const shots = leftoverShots(words, [], 10);
    expect(shots.map((s) => s.id)).toEqual([1, 2, 3]);
    expect(shots[1].text).toBe("");
  });

  it("6: splits long shot with repeated words correctly", () => {
    const words = [];
    for (let i = 0; i < 30; i++) {
      const start = i * 0.5;
      const end = start + 0.4;
      const text = i === 29 ? "a." : "a";
      words.push({ text, start, end });
    }
    const videoSeconds = words[words.length - 1].end;
    const shots = leftoverShots(words, [], videoSeconds);
    
    expect(shots.length).toBeGreaterThan(1);
    
    let prevEnd = -1;
    let totalWords = 0;
    for (const shot of shots) {
      expect(shot.end - shot.start).toBeLessThanOrEqual(12);
      expect(shot.start).toBeGreaterThanOrEqual(prevEnd);
      prevEnd = shot.end;
      if (shot.text) {
        totalWords += shot.text.split(" ").length;
      }
    }
    expect(totalWords).toBe(30);
  });
});

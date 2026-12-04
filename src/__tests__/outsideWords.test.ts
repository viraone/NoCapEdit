import { describe, expect, it } from "vitest";
import { findOutsideWords, removeOutsideWords } from "@/lib/captions/outsideWords";
import { createClip, createProject, type CaptionCue, type VideoProject } from "@/lib/models/project";

function makeProject(clips: { start: number; end: number }[], cues: CaptionCue[]): VideoProject {
  const p = createProject({ id: "p", name: "p" });
  p.clips = clips.map((c) => ({
    ...createClip({ assetId: "a", name: "c", duration: c.end - c.start, width: 1920, height: 1080, hasAudio: true }),
    inPoint: c.start,
    outPoint: c.end,
  }));
  p.cues = cues;
  return p;
}

describe("outsideWords", () => {
  it("fixes start cut", () => {
    const p = makeProject([{ start: 0, end: 10 }], [
      { id: "1", start: 0, end: 0.6, text: "was was awesome. awesome.", words: [{ text: "awesome.", start: 0, end: 0.6 }] },
    ]);
    expect(findOutsideWords(p)).toEqual([{ id: "1", before: "was was awesome. awesome.", after: "awesome." }]);
  });

  it("fixes end cut", () => {
    const p = makeProject([{ start: 0, end: 10 }], [
      { id: "1", start: 8.7, end: 10, text: "I got laid off.", words: [{ text: "I", start: 8.7, end: 8.9 }, { text: "got", start: 8.9, end: 9.1 }, { text: "laid", start: 9.1, end: 9.3 }] },
    ]);
    expect(findOutsideWords(p)).toEqual([{ id: "1", before: "I got laid off.", after: "I got laid" }]);
  });

  it("no fix in middle", () => {
    const p = makeProject([{ start: 0, end: 10 }], [
      { id: "1", start: 3, end: 5, text: "was was awesome. awesome.", words: [{ text: "awesome.", start: 3, end: 3.6 }] },
      { id: "2", start: 3, end: 5, text: "I got laid off.", words: [{ text: "I", start: 3, end: 3.2 }, { text: "got", start: 3.2, end: 3.4 }, { text: "laid", start: 3.4, end: 3.6 }] },
    ]);
    expect(findOutsideWords(p)).toEqual([]);
  });

  it("empty words at start removed, middle kept", () => {
    const p = makeProject([{ start: 0, end: 10 }], [
      { id: "1", start: 0, end: 1, text: "hello", words: [] },
      { id: "2", start: 3, end: 5, text: "hello", words: [] },
    ]);
    expect(findOutsideWords(p)).toEqual([{ id: "1", before: "hello", after: null }]);
    expect(removeOutsideWords(p)).toBe(1);
    expect(p.cues.map((c) => c.id)).toEqual(["2"]);
  });

  it("no words undefined", () => {
    const p = makeProject([{ start: 0, end: 10 }], [
      { id: "1", start: 0, end: 1, text: "hello" },
    ]);
    expect(findOutsideWords(p)).toEqual([]);
  });

  it("reworded no fix", () => {
    const p = makeProject([{ start: 0, end: 10 }], [
      { id: "1", start: 0, end: 10, text: "I got totally laid off.", words: [{ text: "I", start: 0, end: 0.2 }, { text: "got", start: 0.2, end: 0.4 }, { text: "laid", start: 0.4, end: 0.6 }, { text: "off.", start: 0.6, end: 0.8 }] },
    ]);
    expect(findOutsideWords(p)).toEqual([]);
  });

  it("emoji no fix", () => {
    const p = makeProject([{ start: 0, end: 10 }], [
      { id: "1", start: 9, end: 10, text: "awesome 🔥", words: [{ text: "awesome", start: 9, end: 9.5 }] },
    ]);
    expect(findOutsideWords(p)).toEqual([]);
  });

  it("removeOutsideWords drops translatedText and returns count", () => {
    const p = makeProject([{ start: 0, end: 10 }], [
      { id: "1", start: 0, end: 0.6, text: "was was awesome. awesome.", translatedText: "x", words: [{ text: "awesome.", start: 0, end: 0.6 }] },
    ]);
    expect(removeOutsideWords(p)).toBe(1);
    expect(p.cues[0].text).toBe("awesome.");
    expect(p.cues[0].translatedText).toBeUndefined();
    expect(removeOutsideWords(p)).toBe(0);
  });

  it("two clips edge fix", () => {
    const p = makeProject([{ start: 0, end: 5 }, { start: 5, end: 10 }], [
      { id: "1", start: 3, end: 5, text: "I got laid off.", words: [{ text: "I", start: 3, end: 3.2 }, { text: "got", start: 3.2, end: 3.4 }, { text: "laid", start: 3.4, end: 3.6 }] },
    ]);
    expect(findOutsideWords(p)).toEqual([{ id: "1", before: "I got laid off.", after: "I got laid" }]);
  });
});

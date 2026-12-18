import { describe, expect, it } from "vitest";
import { findSpots } from "@/lib/coach/spellingSpots";

describe("findSpots", () => {
  it("finds a text overlay containing a wrong phrase", () => {
    const project = {
      overlays: [
        { id: "o1", kind: "text", text: "Purified air rocks", start: 2, end: 4 },
      ],
      cues: [],
    };
    const spots = findSpots(project, ["purified air"]);
    expect(spots).toEqual([
      { kind: "overlay", id: "o1", start: 2, text: "Purified air rocks" },
    ]);
  });

  it("sorts spots by start, cue before overlay when cue is earlier", () => {
    const project = {
      overlays: [
        { id: "o1", kind: "text", text: "Purified air rocks", start: 9, end: 11 },
      ],
      cues: [
        { id: "c1", start: 5, end: 7, text: "we sell purified air" },
      ],
    };
    const spots = findSpots(project, ["purified air"]);
    expect(spots).toEqual([
      { kind: "cue", id: "c1", start: 5, text: "we sell purified air" },
      { kind: "overlay", id: "o1", start: 9, text: "Purified air rocks" },
    ]);
  });

  it("returns [] when nothing matches", () => {
    const project = {
      overlays: [
        { id: "o1", kind: "text", text: "hello world", start: 2, end: 4 },
      ],
      cues: [
        { id: "c1", start: 5, end: 7, text: "nothing here" },
      ],
    };
    const spots = findSpots(project, ["purified air"]);
    expect(spots).toEqual([]);
  });

  it("returns [] for empty find", () => {
    const project = {
      overlays: [
        { id: "o1", kind: "text", text: "Purified air rocks", start: 2, end: 4 },
      ],
      cues: [
        { id: "c1", start: 5, end: 7, text: "we sell purified air" },
      ],
    };
    const spots = findSpots(project, []);
    expect(spots).toEqual([]);
  });

  it("ignores overlays of another kind", () => {
    const project = {
      overlays: [
        { id: "o1", kind: "image", text: "Purified air rocks", start: 2, end: 4 },
      ],
      cues: [],
    };
    const spots = findSpots(project, ["purified air"]);
    expect(spots).toEqual([]);
  });
});

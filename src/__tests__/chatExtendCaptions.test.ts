import { describe, it, expect } from "vitest";
import { applyClips, planClips } from "@/lib/chat/areas/clipsArea";
import { createProject, createClip, createTextOverlay } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";

describe("extend_piece captions", () => {
  it("pulls first caption to start and stretches last caption to end", () => {
    const p = createProject({ name: "t" });
    const clipA = {
      ...createClip({ assetId: "a", name: "A", duration: 100, width: 1920, height: 1080, hasAudio: true }),
      id: "A",
      inPoint: 0,
      outPoint: 10,
    };
    const clipB = {
      ...createClip({ assetId: "a", name: "B", duration: 100, width: 1920, height: 1080, hasAudio: true }),
      id: "B",
      inPoint: 20,
      outPoint: 30,
    };
    p.clips = [clipA, clipB];
    p.cues = [
      {
        id: "c",
        start: 10,
        end: 20,
        text: "any equal.",
        words: [
          { text: "any", start: 10, end: 11 },
          { text: "equal.", start: 19, end: 20 },
        ],
      },
    ];

    applyClips(p, { type: "extend_piece", summary: "x", clipId: "B", start: 0.4, end: 0.75 });

    const layouts = layoutClips(p.clips);
    const layoutB = layouts.find((l) => l.clip.id === "B");
    const E = layoutB!.end;

    const cue = p.cues.find((c) => c.id === "c")!;
    expect(cue.start).toBeCloseTo(10);
    expect(cue.end).toBeCloseTo(21.15);
    expect(cue.words![cue.words!.length - 1].end).toBeCloseTo(E);
  });

  it("joins a lone last word to the line before it", () => {
    const p = createProject({ name: "t" });
    p.clips = [{ ...createClip({ assetId: "a", name: "A", duration: 100, width: 1920, height: 1080, hasAudio: true }), id: "A", inPoint: 0, outPoint: 10 }];
    p.cues = [
      { id: "1", start: 8, end: 9.8, text: "seem to have any", words: [{ text: "any", start: 9, end: 9.8 }] },
      { id: "2", start: 9.8, end: 10.4, text: "equal.", words: [{ text: "equal.", start: 9.8, end: 10 }] },
    ];

    applyClips(p, { type: "extend_piece", summary: "x", clipId: "A", start: 0, end: 0.75 });

    expect(p.cues.map((c) => c.text)).toEqual(["seem to have any equal."]);
    expect(p.cues[0].end).toBeCloseTo(10.75);
  });

  it("keeps an end card up to the new end", () => {
    const p = createProject({ name: "t" });
    p.clips = [{ ...createClip({ assetId: "a", name: "A", duration: 100, width: 1920, height: 1080, hasAudio: true }), id: "A", inPoint: 0, outPoint: 10 }];
    const card = { ...createTextOverlay("title", 6, 10), id: "card" };
    const early = { ...createTextOverlay("title", 0, 3), id: "hook" };
    p.overlays = [early, card];

    applyClips(p, { type: "extend_piece", summary: "x", clipId: "A", start: 0, end: 0.5 });

    expect(p.overlays.map((o) => o.end)).toEqual([3, 10.5]);
  });

  it("names the piece by its time and quotes how the captions end", () => {
    const p = createProject({ name: "t" });
    const clip = (id: string, inPoint: number) => ({ ...createClip({ assetId: "a", name: id, duration: 100, width: 1920, height: 1080, hasAudio: true }), id, inPoint, outPoint: inPoint + 10.9 });
    p.clips = [clip("A", 0), clip("B", 20)];
    p.cues = [{ id: "1", start: 20, end: 21.8, text: "seem to have any equal." }];

    const result = planClips(p, { type: "extend_piece", piece: 2, start: 0.4, end: 0.15 });

    expect(JSON.stringify(result)).toContain("Make piece 2 (at 0:10.0, the final clip) longer");
    expect(JSON.stringify(result)).toContain("\\\"equal.\\\" still shows as the last word of the captions");
  });
});


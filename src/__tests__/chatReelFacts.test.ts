import { describe, it, expect } from "vitest";
import { reelFacts } from "@/lib/chat/reelFacts";
import { createProject, createClip } from "@/lib/models/project";
import type { VideoProject, Clip, CaptionCue } from "@/lib/models/project";

function makeClip(name: string, inPoint: number, outPoint: number, speed = 1): Clip {
  const c = createClip({
    assetId: `asset-${name}`,
    name,
    duration: outPoint,
    width: 1080,
    height: 1920,
    hasAudio: true,
  });
  c.inPoint = inPoint;
  c.outPoint = outPoint;
  c.speed = speed;
  return c;
}

function makeProject(overrides: Partial<VideoProject> = {}): VideoProject {
  const clips = [
    makeClip("moment-1", 0, 8),
    makeClip("moment-2", 0, 5),
    makeClip("moment-3", 0, 6),
    makeClip("moment-4", 0, 4),
  ];
  const cues: CaptionCue[] = [
    { id: "c1", start: 1.0, end: 2.0, text: "Hello guys." },
    { id: "c2", start: 5.6, end: 6.5, text: "That was funny guys." },
    { id: "c3", start: 20.0, end: 21.0, text: "Another line." },
  ];
  return createProject({
    clips,
    cues,
    ...overrides,
  });
}

describe("reelFacts", () => {
  it("reports no captions when cues is empty", () => {
    const p = makeProject({ cues: [] });
    const out = reelFacts(p);
    expect(out).toContain("no captions");
    expect(out).toContain("unknown");
    expect(out).not.toContain("What is said (captions):\n");
  });

  it("lists caption text when cues exist", () => {
    const cue: CaptionCue = { id: "c1", start: 1.5, end: 2.5, text: "hello there" };
    const p = makeProject({ cues: [cue] });
    const out = reelFacts(p);
    expect(out).toContain("What is said (captions):");
    expect(out).toContain("hello there");
    expect(out).not.toContain("no captions");
  });

  it("says no text on screen when there are no text overlays", () => {
    const p = makeProject({ overlays: [] });
    const out = reelFacts(p);
    expect(out).toContain("Words on screen: none.");
    expect(out).toContain("add_title");
    expect(out).not.toMatch(/^- T1/m);
  });

  it("lists T1 when there is one text overlay", () => {
    const p = makeProject({
      overlays: [
        {
          id: "t1",
          kind: "text",
          variant: "title",
          text: "Hello",
          start: 0,
          end: 5,
          x: 0.5,
          y: 0.22,
          fontSize: 0.05,
          fontFamily: "montserrat",
          color: "#ffffff",
          background: null,
          bold: true,
          italic: false,
          align: "center",
          opacity: 1,
          rotation: 0,
          maxWidth: 0.85,
        },
      ],
    });
    const out = reelFacts(p);
    expect(out).toContain("- T1");
    expect(out).not.toContain("Words on screen: none");
  });
});

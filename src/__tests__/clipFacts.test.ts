import { describe, it, expect } from "vitest";
import { clipFacts, formatClock, copyText } from "@/lib/edit/clipFacts";
import type { Clip, CaptionCue } from "@/lib/models/project";

function clip(id: string, inPoint: number, outPoint: number, extra?: Partial<Clip>): Clip {
  return {
    id,
    assetId: "a",
    name: id,
    duration: 100,
    width: 1080,
    height: 1920,
    hasAudio: true,
    inPoint,
    outPoint,
    speed: 1,
    preservePitch: true,
    zoom: 1,
    pan: { x: 0, y: 0 },
    volume: 1,
    background: "#000",
    transition: { type: "none", duration: 0 },
    ...extra,
  };
}

describe("clipFacts", () => {
  it("computes basic facts for the second clip with no transition", () => {
    const c1 = clip("c1", 0, 10);
    const c2 = clip("c2", 20, 25);
    const project = { clips: [c1, c2], cues: [] };
    const facts = clipFacts(project, "c2");
    expect(facts).not.toBeNull();
    expect(facts!.start).toBe(10);
    expect(facts!.end).toBe(15);
    expect(facts!.sourceStart).toBe(20);
    expect(facts!.index).toBe(1);
    expect(facts!.count).toBe(2);
  });

  it("handles transition overlap", () => {
    const c1 = clip("c1", 0, 10, { transition: { type: "fade", duration: 1 } });
    const c2 = clip("c2", 20, 25);
    const project = { clips: [c1, c2], cues: [] };
    const f1 = clipFacts(project, "c1");
    const f2 = clipFacts(project, "c2");
    expect(f2!.start).toBe(9);
    expect(f2!.fadeIn).toBe(1);
    expect(f1!.fadeOut).toBe(1);
    expect(f1!.transitionType).toBe("fade");
  });

  it("filters and marks captions", () => {
    const c1 = clip("c1", 0, 10);
    const c2 = clip("c2", 20, 25);
    const cue1: CaptionCue = { id: "q1", start: 8, end: 12, text: "one" };
    const cue2: CaptionCue = { id: "q2", start: 16, end: 18, text: "two" };
    const project = { clips: [c1, c2], cues: [cue1, cue2] };
    const facts = clipFacts(project, "c2");
    expect(facts!.captions.length).toBe(1);
    expect(facts!.captions[0].id).toBe("q1");
    expect(facts!.captions[0].cutAtStart).toBe(true);
    expect(facts!.captions[0].cutAtEnd).toBe(false);
  });

  it("returns null for unknown id", () => {
    const c1 = clip("c1", 0, 10);
    const project = { clips: [c1], cues: [] };
    expect(clipFacts(project, "unknown")).toBeNull();
  });

  it("determines soundSource", () => {
    const cCleaned = clip("c1", 0, 10, { audioAssetId: "audio" });
    const cNone = clip("c2", 0, 10, { hasAudio: false });
    const cStill = clip("c3", 0, 10, { still: true });
    const project = { clips: [cCleaned, cNone, cStill], cues: [] };
    expect(clipFacts(project, "c1")!.soundSource).toBe("cleaned");
    expect(clipFacts(project, "c2")!.soundSource).toBe("none");
    expect(clipFacts(project, "c3")!.soundSource).toBe("none");
  });

  it("formats clock correctly", () => {
    expect(formatClock(51.784)).toBe("0:51.78");
    expect(formatClock(125.5)).toBe("2:05.50");
    expect(formatClock(-3)).toBe("0:00.00");
  });

  it("formats copyText correctly", () => {
    const c1 = clip("c1", 0, 10);
    const c2 = clip("c2", 20, 25);
    const project = { clips: [c1, c2], cues: [] };
    const facts = clipFacts(project, "c2")!;
    const text = copyText(facts);
    expect(text).toContain("0:10.00–0:15.00");
    expect(text).toContain("captions: none");
  });
});

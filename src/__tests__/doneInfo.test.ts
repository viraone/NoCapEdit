import { describe, it, expect } from "vitest";
import { doneInfo } from "@/lib/chat/doneInfo";
import { createProject, createClip } from "@/lib/models/project";
import type { VideoProject, Clip, CaptionCue, Overlay } from "@/lib/models/project";

function makeClip(id: string, duration: number, extra: Partial<Clip> = {}): Clip {
  return {
    ...createClip({ assetId: "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
    id,
    ...extra,
  } as unknown as Clip;
}

function makeProject(clips: Clip[], cues: CaptionCue[] = [], overlays: Overlay[] = []): VideoProject {
  const p = createProject({ name: "t" });
  p.clips = clips;
  p.cues = cues;
  p.overlays = overlays;
  return p as unknown as VideoProject;
}

describe("doneInfo", () => {
  it("returns null spot for identical projects", () => {
    const clips = [makeClip("A", 10)];
    const before = makeProject(clips);
    const after = makeProject(clips);
    const info = doneInfo(before, after);
    expect(info.spot).toBeNull();
    expect(info.before).toBe(info.after);
  });

  it("detects outPoint trim", () => {
    const beforeClips = [makeClip("A", 20, { inPoint: 0, outPoint: 11.6, speed: 1 })];
    const afterClips = [makeClip("A", 20, { inPoint: 0, outPoint: 11.3, speed: 1 })];
    const before = makeProject(beforeClips);
    const after = makeProject(afterClips);
    const info = doneInfo(before, after);
    expect(info.spot).toBeCloseTo(11.3, 3);
    expect(info.after).toBeCloseTo(info.before - 0.3, 3);
  });

  it("detects caption text change", () => {
    const clips = [makeClip("A", 10)];
    const before = makeProject(clips, [{ id: "c1", text: "hello", start: 4, end: 5 }]);
    const after = makeProject(clips, [{ id: "c1", text: "world", start: 4, end: 5 }]);
    const info = doneInfo(before, after);
    expect(info.spot).toBe(4);
  });

  it("detects removed caption", () => {
    const clips = [makeClip("A", 10)];
    const before = makeProject(clips, [{ id: "c1", text: "hello", start: 4, end: 5 }]);
    const after = makeProject(clips, []);
    const info = doneInfo(before, after);
    expect(info.spot).toBe(4);
  });

  it("detects added overlay", () => {
    const clips = [makeClip("A", 10)];
    const before = makeProject(clips, [], []);
    const after = makeProject(clips, [], [{ id: "o1", kind: "text", variant: "title", text: "hi", start: 2, end: 3, x: 0.5, y: 0.5, fontSize: 0.05, fontFamily: "inter", color: "#fff", background: null, bold: true, italic: false, align: "center", opacity: 1, rotation: 0, maxWidth: 0.85 }]);
    const info = doneInfo(before, after);
    expect(info.spot).toBe(2);
  });
});

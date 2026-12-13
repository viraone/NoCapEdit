import { describe, expect, it, vi } from "vitest";
import { hearSection } from "@/lib/coach/hearSections";
import { sectionParts } from "@/lib/coach/reference";
import { createClip, createProject } from "@/lib/models/project";
import type { VideoProject } from "@/lib/models/project";

function makeProject(): VideoProject {
  const clip = createClip({ assetId: "a1", name: "clip", duration: 100, width: 1920, height: 1080, hasAudio: true });
  return createProject({ clips: [clip], overlays: [] });
}

describe("hearSection", () => {
  it("passes a copy with cues [] and a clip cut to the span, returns joined lines, leaves original unchanged", async () => {
    const p = makeProject();
    const listen = vi.fn(async (_project: VideoProject) => { void _project; return [{ text: "hello" }, { text: "world" }]; });
    const result = await hearSection(p, { start: 40, end: 60 }, { listen });
    expect(result).toBe("hello world");
    const copy = listen.mock.calls[0][0];
    expect(copy.cues).toEqual([]);
    expect(copy.clips[0].inPoint).toBe(40);
    expect(copy.clips[0].outPoint).toBe(60);
    expect(p.clips[0].inPoint).toBe(0);
    expect(p.clips[0].outPoint).toBe(100);
  });

  it("returns null when listen throws", async () => {
    const p = makeProject();
    const listen = vi.fn(async (_project: VideoProject) => { void _project; throw new Error("boom"); });
    const result = await hearSection(p, { start: 40, end: 60 }, { listen });
    expect(result).toBeNull();
  });

  it("returns null for empty span without calling listen", async () => {
    const p = makeProject();
    const listen = vi.fn(async (_project: VideoProject) => { void _project; return [{ text: "x" }]; });
    const result = await hearSection(p, { start: 50, end: 50 }, { listen });
    expect(result).toBeNull();
    expect(listen).not.toHaveBeenCalled();
  });
});

describe("sectionParts", () => {
  it("returns parts for the span", () => {
    const p = makeProject();
    expect(sectionParts(p, { start: 40, end: 60 })).toEqual([
      { assetId: "a1", inPoint: 40, outPoint: 60, speed: 1 },
    ]);
  });
});

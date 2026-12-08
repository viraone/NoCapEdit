import { describe, expect, it } from "vitest";
import type { VideoProject } from "@/lib/models/project";
import { cutsPromise, fixTargetTime, openingKey, promiseFacts, openingChosen } from "@/lib/coach/promise";
import { createProject, createClip } from "@/lib/models/project";
import type { Clip } from "@/lib/models/project";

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
  const clips = [makeClip("moment-1", 0, 90)];
  return createProject({
    clips,
    cues: [],
    overlays: [],
    music: null,
    ...overrides,
  });
}

describe("openingKey", () => {
  it("returns empty when there are no clips", () => {
    const project = { clips: [] } as unknown as VideoProject;
    expect(openingKey(project)).toBe("");
  });

  it("uses the first clip's asset id and inPoint to 2 decimals", () => {
    const project = { clips: [{ assetId: "a1", inPoint: 29.4 }, { assetId: "a2", inPoint: 0 }] } as unknown as VideoProject;
    expect(openingKey(project)).toBe("a1:29.40");
  });
});

describe("cutsPromise", () => {
  it("is false when line is null", () => {
    expect(cutsPromise(10, null)).toBe(false);
  });

  it("is false within the 0.3s grace", () => {
    expect(cutsPromise(5.3, { start: 5 })).toBe(false);
  });

  it("is true past the grace", () => {
    expect(cutsPromise(5.4, { start: 5 })).toBe(true);
  });
});

describe("fixTargetTime", () => {
  it("parses m:ss.s", () => {
    expect(fixTargetTime("cut at 0:29.4 please")).toBe(29.4);
  });

  it("parses m:ss", () => {
    expect(fixTargetTime("start 1:05")).toBe(65);
  });

  it("returns null when no time", () => {
    expect(fixTargetTime("no time here")).toBeNull();
  });
});

describe("promiseFacts", () => {
  it("is empty when no promise and no opening", () => {
    expect(promiseFacts("   ", false)).toBe("");
  });

  it("includes the promise line when set", () => {
    const out = promiseFacts("a joke", false);
    expect(out.startsWith("\n")).toBe(true);
    expect(out).toContain('promise (what it is about): "a joke"');
  });

  it("includes the opening line when set", () => {
    const out = promiseFacts(undefined, true);
    expect(out).toBe("\nThe opening has been chosen. Do not suggest trimming, cutting or moving the start of the video.");
  });
});

describe("openingChosen", () => {
  it("is true when cut_start moves the start", () => {
    const before = makeProject();
    const after = makeProject({ clips: [makeClip("moment-1", 10, 90)] });
    const changes = [{ type: "cut_start" }];
    expect(openingChosen(before, after, changes)).toBe(true);
  });

  it("is false when fit_length only shortens the end", () => {
    const before = makeProject();
    const after = makeProject({ clips: [makeClip("moment-1", 0, 45)] });
    const changes = [{ type: "fit_length" }];
    expect(openingChosen(before, after, changes)).toBe(false);
  });

  it("is false for a title-only change even if start moved", () => {
    const before = makeProject();
    const after = makeProject({ clips: [makeClip("moment-1", 10, 90)] });
    const changes = [{ type: "add_title" }];
    expect(openingChosen(before, after, changes)).toBe(false);
  });

  it("is true when open_with_laugh puts a new first clip", () => {
    const before = makeProject();
    const after = makeProject({ clips: [makeClip("moment-2", 50, 53), makeClip("moment-1", 0, 90)] });
    const changes = [{ type: "open_with_laugh" }];
    expect(openingChosen(before, after, changes)).toBe(true);
  });
});

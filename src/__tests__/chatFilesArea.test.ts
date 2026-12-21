import { describe, expect, it } from "vitest";
import { createProject, createClip, createTextOverlay } from "@/lib/models/project";
import { planFiles, applyFiles, FILE_ACTIONS, type FilesChange } from "@/lib/chat/areas/filesArea";
import { NOT_POSSIBLE } from "@/lib/chat/areas/shared";

const makeProject = () => {
  const p = createProject({ name: "t" });
  p.clips = [{ ...createClip({ assetId: "a", name: "A", duration: 20, width: 1920, height: 1080, hasAudio: true }), id: "A" }];
  p.overlays.push({ ...createTextOverlay("title", 2, 6), id: "txt" });
  return p;
};

const changeOf = (r: ReturnType<typeof planFiles>): FilesChange => {
  if (!r || !("change" in r)) {
    throw new Error("no change planned");
  }
  return r.change;
};

describe("planFiles", () => {
  it("returns null for unknown type", () => {
    const p = makeProject();
    expect(planFiles(p, { type: "nope" })).toBeNull();
  });

  it("add_picture with no times covers whole video", () => {
    const p = makeProject();
    const r = planFiles(p, { type: "add_picture" });
    const c = changeOf(r);
    if (c.type !== "add_picture") {
      throw new Error("wrong type");
    }
    expect(c.start).toBe(0);
    expect(c.end).toBe(20);
    expect(c.y).toBeNull();
    expect(c.width).toBeNull();
    expect(c.summary).toBe("Add your picture (the one you pasted here, or one you choose), for the whole video");
  });

  it("add_picture with from, to and size", () => {
    const p = makeProject();
    const r = planFiles(p, { type: "add_picture", from: "0:05", to: "0:10", size: 20 });
    const c = changeOf(r);
    if (c.type !== "add_picture") {
      throw new Error("wrong type");
    }
    expect(c.start).toBe(5);
    expect(c.end).toBe(10);
    expect(c.width).toBe(0.2);
  });

  it("add_picture with out of range size is refused", () => {
    const p = makeProject();
    const r = planFiles(p, { type: "add_picture", size: 500 });
    expect(r).toEqual({ refused: NOT_POSSIBLE });
  });

  it("add_picture with bad where is refused", () => {
    const p = makeProject();
    const r = planFiles(p, { type: "add_picture", where: "sideways" });
    expect(r).toEqual({ refused: NOT_POSSIBLE });
  });

  it("add_music with no volume", () => {
    const p = makeProject();
    const r = planFiles(p, { type: "add_music" });
    const c = changeOf(r);
    if (c.type !== "add_music") {
      throw new Error("wrong type");
    }
    expect(c.volume).toBeNull();
    expect(c.summary).toBe("Add music from a file you choose");
  });

  it("add_music with volume", () => {
    const p = makeProject();
    const r = planFiles(p, { type: "add_music", volume: 30 });
    const c = changeOf(r);
    if (c.type !== "add_music") {
      throw new Error("wrong type");
    }
    expect(c.volume).toBe(0.3);
  });

  it("stick_to_video T1", () => {
    const p = makeProject();
    const r = planFiles(p, { type: "stick_to_video", text: "T1" });
    const c = changeOf(r);
    if (c.type !== "stick_to_video") {
      throw new Error("wrong type");
    }
    expect(c.overlayId).toBe("txt");
    expect(c.summary).toBe("Make T1 follow what it sits on in the video");
  });

  it("stick_to_video T9 not found", () => {
    const p = makeProject();
    const r = planFiles(p, { type: "stick_to_video", text: "T9" });
    expect(r).toEqual({ refused: "There is nothing on screen with that number." });
  });

  it("stick_to_video with no reference is refused", () => {
    const p = makeProject();
    const r = planFiles(p, { type: "stick_to_video" });
    expect(r).toEqual({ refused: NOT_POSSIBLE });
  });

  it("unstick with no track is refused", () => {
    const p = makeProject();
    const r = planFiles(p, { type: "unstick", text: "T1" });
    expect(r).toEqual({ refused: "That is not following anything." });
  });

  it("unstick after giving a track applies", () => {
    const p = makeProject();
    (p.overlays[0] as { track?: unknown }).track = { keyframes: [] };
    const r = planFiles(p, { type: "unstick", text: "T1" });
    const c = changeOf(r);
    expect(applyFiles(p, c)).toBe(true);
    expect((p.overlays[0] as { track?: unknown }).track).toBeNull();
  });

  it("add_intro_picture defaults to 3 seconds", () => {
    const p = makeProject();
    const r = planFiles(p, { type: "add_intro_picture" });
    const c = changeOf(r);
    if (c.type !== "add_intro_picture") {
      throw new Error("wrong type");
    }
    expect(c.seconds).toBe(3);
    expect(c.summary).toContain("before the video starts");
  });

  it("add_intro_picture with seconds 2", () => {
    const p = makeProject();
    const r = planFiles(p, { type: "add_intro_picture", seconds: 2 });
    const c = changeOf(r);
    if (c.type !== "add_intro_picture") {
      throw new Error("wrong type");
    }
    expect(c.seconds).toBe(2);
  });

  it("add_intro_picture with seconds 0.5 is refused", () => {
    const p = makeProject();
    const r = planFiles(p, { type: "add_intro_picture", seconds: 0.5 });
    expect(r).toEqual({ refused: NOT_POSSIBLE });
  });

  it("add_intro_picture with seconds 11 is refused", () => {
    const p = makeProject();
    const r = planFiles(p, { type: "add_intro_picture", seconds: 11 });
    expect(r).toEqual({ refused: NOT_POSSIBLE });
  });

  it("add_intro_picture with seconds two is refused", () => {
    const p = makeProject();
    const r = planFiles(p, { type: "add_intro_picture", seconds: "two" });
    expect(r).toEqual({ refused: NOT_POSSIBLE });
  });

  it("add_intro_picture with no clips is refused", () => {
    const p = createProject({ name: "t" });
    const r = planFiles(p, { type: "add_intro_picture" });
    expect(r).toEqual({ refused: "There is no video yet." });
  });

  it("FILE_ACTIONS includes add_intro_picture", () => {
    expect(FILE_ACTIONS).toContain("add_intro_picture");
  });
});

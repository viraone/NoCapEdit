import { describe, it, expect } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import { planClips } from "@/lib/chat/areas/clipsArea";

describe("finish_sentence plan", () => {
  const project = createProject({ name: "t" });
  const clipA = {
    ...createClip({ assetId: "a", name: "A", duration: 100, width: 1920, height: 1080, hasAudio: true }),
    id: "A",
    inPoint: 4,
    outPoint: 11,
  };
  const clipB = {
    ...createClip({ assetId: "a", name: "B", duration: 100, width: 1920, height: 1080, hasAudio: true }),
    id: "B",
    inPoint: 24,
    outPoint: 29,
  };
  project.clips = [clipA, clipB];

  it("at 0:00 targets start", () => {
    const res = planClips(project, { type: "finish_sentence", at: "0:00" });
    expect(res).not.toBeNull();
    if (res && "change" in res) {
      expect(res.change.type).toBe("finish_sentence");
      if (res.change.type === "finish_sentence") {
        expect(res.change.targets).toEqual([{ assetId: "a", side: "start", source: 4 }]);
        expect(res.change.summary).toContain("at the start");
      }
    } else {
      throw new Error("Expected change");
    }
  });

  it("at end targets end", () => {
    const res = planClips(project, { type: "finish_sentence", at: "end" });
    expect(res).not.toBeNull();
    if (res && "change" in res) {
      if (res.change.type === "finish_sentence") {
        expect(res.change.targets).toEqual([{ assetId: "a", side: "end", source: 29 }]);
        expect(res.change.summary).toContain("at the end");
      }
    } else {
      throw new Error("Expected change");
    }
  });

  it("at 0:07 targets join", () => {
    const res = planClips(project, { type: "finish_sentence", at: "0:07" });
    expect(res).not.toBeNull();
    if (res && "change" in res) {
      if (res.change.type === "finish_sentence") {
        expect(res.change.targets).toEqual([
          { assetId: "a", side: "end", source: 11 },
          { assetId: "a", side: "start", source: 24 },
        ]);
        expect(res.change.summary).toContain("0:07");
      }
    } else {
      throw new Error("Expected change");
    }
  });

  it("at 7.4 number targets join", () => {
    const res = planClips(project, { type: "finish_sentence", at: 7.4 });
    expect(res).not.toBeNull();
    if (res && "change" in res) {
      if (res.change.type === "finish_sentence") {
        expect(res.change.targets).toEqual([
          { assetId: "a", side: "end", source: 11 },
          { assetId: "a", side: "start", source: 24 },
        ]);
      }
    } else {
      throw new Error("Expected change");
    }
  });

  it("at 0:03.6 refused", () => {
    const res = planClips(project, { type: "finish_sentence", at: "0:03.6" });
    expect(res).not.toBeNull();
    if (res && "refused" in res) {
      expect(res.refused).toBe("No cut is near that time.");
    } else {
      throw new Error("Expected refusal");
    }
  });

  it("at soon refused", () => {
    const res = planClips(project, { type: "finish_sentence", at: "soon" });
    expect(res).not.toBeNull();
    if (res && "refused" in res) {
      expect(res.refused).toBeDefined();
    } else {
      throw new Error("Expected refusal");
    }
  });
});

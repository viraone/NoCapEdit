import { describe, it, expect } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import { applyBigFace } from "@/lib/coach/faceOpening";
import type { Box } from "@/lib/coach/hookRules";
import type { Frame } from "@/lib/captions/renderer";

describe("applyBigFace", () => {
  const frame: Frame = { width: 1080, height: 1920 };

  it("zooms the first piece when face is small", () => {
    const clip = createClip({
      assetId: "a1",
      name: "test",
      duration: 10,
      width: 1920,
      height: 1080,
      hasAudio: true,
    });
    // Make it long enough to split
    clip.outPoint = 10;
    clip.inPoint = 0;
    clip.zoom = 1;
    clip.pan = { x: 0, y: 0 };
    clip.reframe = null;

    const project = createProject({ clips: [clip] });
    const face: Box = { x: 0.5, y: 0.5, w: 0.1, h: 0.1 };

    const result = applyBigFace(project, face, frame);
    expect(result).toBe(true);
    
    // Should have split into 2 clips
    expect(project.clips.length).toBe(2);
    
    const firstPiece = project.clips[0];
    const secondPiece = project.clips[1];

    // First piece should be zoomed
    expect(firstPiece.zoom).toBeGreaterThan(1);
    expect(firstPiece.reframe).toBeUndefined();
    
    // Second piece should keep old zoom
    expect(secondPiece.zoom).toBe(1);
  });

  it("returns false and changes nothing when face is already big", () => {
    const clip = createClip({
      assetId: "a1",
      name: "test",
      duration: 10,
      width: 1920,
      height: 1080,
      hasAudio: true,
    });
    clip.outPoint = 10;
    clip.inPoint = 0;
    clip.zoom = 1;
    clip.pan = { x: 0, y: 0 };
    clip.reframe = null;

    const project = createProject({ clips: [clip] });
    const face: Box = { x: 0.5, y: 0.5, w: 0.3, h: 0.3 };

    const result = applyBigFace(project, face, frame);
    expect(result).toBe(false);
    
    // Should not have split
    expect(project.clips.length).toBe(1);
    expect(project.clips[0].zoom).toBe(1);
  });
});

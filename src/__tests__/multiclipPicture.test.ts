import { describe, expect, it } from "vitest";
import { pickPerformer, assignJobs, PoseBox, Picture } from "@/lib/multiclip/pictureReport";

describe("pickPerformer", () => {
  it("selects the performer group over audience and ignores one-off boxes", () => {
    const frames: PoseBox[][] = [];
    const numFrames = 10;

    for (let i = 0; i < numFrames; i++) {
      const frame: PoseBox[] = [];

      // Performer: present in 9 of 10 frames (skip frame 5)
      if (i !== 5) {
        frame.push({ x: 0.47, top: 0.54, bottom: 0.90, low: "ankles" });
      }

      // Audience 1: present in all 10 frames
      frame.push({ x: 0.35, top: 0.80, bottom: 0.95, low: "hips" });

      // Audience 2: present in all 10 frames
      frame.push({ x: 0.79, top: 0.74, bottom: 0.95, low: "hips" });

      // One-off box high in picture in frame 0 only
      if (i === 0) {
        frame.push({ x: 0.5, top: 0.1, bottom: 0.3, low: "shoulders" });
      }

      frames.push(frame);
    }

    const performer = pickPerformer(frames);
    expect(performer).not.toBeNull();
    expect(performer!.x).toBeCloseTo(0.47, 2);
    expect(performer!.top).toBeCloseTo(0.54, 2);
    expect(performer!.wholeBody).toBe(true);
  });
});

describe("assignJobs", () => {
  it("assigns jobs correctly based on height and wholeBody", () => {
    const pictures: Picture[] = [
      { id: "A", width: 1920, height: 1080, light: 100, performer: { x: 0.5, top: 0.2, height: 0.59, wholeBody: true, frame: 0 } },
      { id: "B", width: 1920, height: 1080, light: 100, performer: { x: 0.5, top: 0.2, height: 0.40, wholeBody: true, frame: 0 } },
      { id: "C", width: 1920, height: 1080, light: 100, performer: { x: 0.5, top: 0.2, height: 0.65, wholeBody: true, frame: 0 } },
      { id: "D", width: 1920, height: 1080, light: 100, performer: { x: 0.5, top: 0.2, height: 0.38, wholeBody: false, frame: 0 } },
      { id: "E", width: 3840, height: 2160, light: 100, performer: { x: 0.5, top: 0.2, height: 0.30, wholeBody: false, frame: 0 } },
    ];

    const angles = assignJobs(pictures);
    
    expect(angles[0].id).toBe("A");
    expect(angles[0].job).toBe("main");
    
    expect(angles[1].id).toBe("C");
    expect(angles[1].job).toBe("close");
    
    expect(angles[2].id).toBe("E");
    expect(angles[2].job).toBe("crop");
    
    expect(angles[3].id).toBe("B");
    expect(angles[3].job).toBe("wide");
    
    expect(angles[4].id).toBe("D");
    expect(angles[4].job).toBe("backup");
  });

  it("does not make a part picture main when another seen picture exists, and notes partial coverage", () => {
    const pictures: Picture[] = [
      { id: "P", width: 1920, height: 1080, light: 100, performer: { x: 0.5, top: 0.2, height: 0.55, wholeBody: true, frame: 0 }, part: true },
      { id: "Q", width: 1920, height: 1080, light: 100, performer: { x: 0.5, top: 0.2, height: 0.50, wholeBody: true, frame: 0 } },
    ];

    const angles = assignJobs(pictures);
    const mainAngle = angles.find(a => a.job === "main");
    expect(mainAngle!.id).toBe("Q");

    const partAngle = angles.find(a => a.id === "P");
    expect(partAngle!.why.endsWith("Covers only part of your set.")).toBe(true);
  });
});

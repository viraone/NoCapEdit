import { describe, expect, it } from "vitest";
import type { VideoProject } from "@/lib/models/project";
import { captionsTooLow, raiseCaptions } from "@/lib/coach/captionHeight";

function makeProject(overrides: Record<string, unknown> = {}): VideoProject {
  return { id: "p1", captions: { visible: true }, cues: [], subtitleStyle: { y: 0.5 }, ...overrides } as unknown as VideoProject;
}

describe("captionHeight", () => {
  it("style y 0.86 -> captionsTooLow true, after raiseCaptions y is 0.74 and captionsTooLow false", () => {
    const project = makeProject({
      subtitleStyle: { y: 0.86 },
      cues: [{ text: "hi" }],
    });

    expect(captionsTooLow(project)).toBe(true);

    raiseCaptions(project);

    expect(project.subtitleStyle.y).toBe(0.74);
    expect(captionsTooLow(project)).toBe(false);
  });

  it("y 0.5 -> false and unchanged by raiseCaptions", () => {
    const project = makeProject({
      subtitleStyle: { y: 0.5 },
      cues: [{ text: "hi" }],
    });

    expect(captionsTooLow(project)).toBe(false);

    raiseCaptions(project);

    expect(project.subtitleStyle.y).toBe(0.5);
  });

  it("no cues -> false", () => {
    const project = makeProject({
      subtitleStyle: { y: 0.86 },
      cues: [],
    });

    expect(captionsTooLow(project)).toBe(false);
  });

  it("captions hidden -> false", () => {
    const project = makeProject({
      captions: { visible: false },
      subtitleStyle: { y: 0.86 },
      cues: [{ text: "hi" }],
    });

    expect(captionsTooLow(project)).toBe(false);
  });

  it("TikTok with y 0.86 -> false", () => {
    const project = makeProject({
      reel: { platform: "tiktok" },
      subtitleStyle: { y: 0.86 },
      cues: [{ text: "hi" }],
    });

    expect(captionsTooLow(project)).toBe(false);
  });

  it("style y 0.5 with anchors y 0.9 and 0.3 -> true, after raiseCaptions they are 0.74 and 0.3", () => {
    const project = makeProject({
      subtitleStyle: { y: 0.5 },
      cues: [
        { text: "a", anchor: { y: 0.9 } },
        { text: "b", anchor: { y: 0.3 } },
      ],
    });

    expect(captionsTooLow(project)).toBe(true);

    raiseCaptions(project);

    expect(project.cues[0].anchor?.y).toBe(0.74);
    expect(project.cues[1].anchor?.y).toBe(0.3);
  });
});

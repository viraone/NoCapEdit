import { describe, it, expect } from "vitest";
import { keepPieces } from "@/lib/coach/keepPieces";
import { currentBanner } from "@/lib/coach/banner";
import type { VideoProject } from "@/lib/models/project";

function makeDraft(): VideoProject {
  return {
    formatId: "16:9",
    clips: [],
    overlays: [],
    cues: [],
    music: null,
    subtitleStyle: null,
    captions: [],
  } as unknown as VideoProject;
}

describe("keepPieces with screenWords", () => {
  it("adds a banner with the words when screenWords is given", () => {
    const draft = makeDraft();
    const pieces = [
      { start: 0, end: 5 },
      { start: 6, end: 10 },
    ];
    const words = "Hello World";
    keepPieces(draft, pieces, words);
    const banner = currentBanner(draft);
    expect(banner).not.toBeNull();
    expect(banner!.text).toBe(words);
    expect(banner!.whole).toBe(false);
  });

  it("does not add a banner when screenWords is not given", () => {
    const draft = makeDraft();
    const pieces = [
      { start: 0, end: 5 },
      { start: 6, end: 10 },
    ];
    keepPieces(draft, pieces);
    const banner = currentBanner(draft);
    expect(banner).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { firstSentenceEnd, fitBanner } from "@/lib/coach/bannerFit";
import { BANNER_ID } from "@/lib/coach/banner";
import { createClip, createProject, createTextOverlay } from "@/lib/models/project";
import type { VideoProject, CaptionCue } from "@/lib/models/project";

describe("firstSentenceEnd", () => {
  it("returns null for empty list", () => {
    expect(firstSentenceEnd([])).toBeNull();
  });

  it("returns null when no full stop", () => {
    const cues = [
      { start: 0, end: 1, text: "Hello" },
      { start: 1, end: 2, text: "World" },
    ];
    expect(firstSentenceEnd(cues)).toBeNull();
  });

  it("returns end of first sentence", () => {
    const cues = [
      { start: 0, end: 1, text: "Honestly I just" },
      { start: 1, end: 2.9, text: "propped it on the litter box." },
      { start: 3, end: 4, text: "Next." },
    ];
    expect(firstSentenceEnd(cues)).toBe(2.9);
  });

  it("handles closing quotes/brackets", () => {
    const cues = [
      { start: 0, end: 1, text: "He said \"Stop.\"" },
    ];
    expect(firstSentenceEnd(cues)).toBe(1);
  });

  it("ignores empty text cues", () => {
    const cues = [
      { start: 0, end: 1, text: "   " },
      { start: 1, end: 2, text: "Done." },
    ];
    expect(firstSentenceEnd(cues)).toBe(2);
  });
});

describe("fitBanner", () => {
  const makeDraft = (
    clips: Parameters<typeof createClip>[0][] = [],
    cues: CaptionCue[] = [],
    overlays: ReturnType<typeof createTextOverlay>[] = []
  ): VideoProject => {
    const clipObjs = clips.map((c) => createClip(c));
    return createProject({ clips: clipObjs, cues, overlays });
  };

  const makeBanner = (start: number, end: number) => {
    const o = createTextOverlay("title", start, end);
    o.id = BANNER_ID + "-x";
    return o;
  };

  it("sets start 0 and end to sentence end if within bounds", () => {
    // Clips run 20 seconds
    const clip = { assetId: "a", name: "c", duration: 20, width: 100, height: 100, hasAudio: true, inPoint: 0, outPoint: 20, speed: 1 };
    const banner = makeBanner(6, 11);
    const cues: CaptionCue[] = [
      { id: "1", start: 0, end: 1, text: "Start" },
      { id: "2", start: 1, end: 2.9, text: "End." },
    ];
    const draft = makeDraft([clip], cues, [banner]);

    fitBanner(draft);

    expect(banner.start).toBe(0);
    expect(banner.end).toBe(2.9);
  });

  it("clamps to min 2 seconds", () => {
    const clip = { assetId: "a", name: "c", duration: 20, width: 100, height: 100, hasAudio: true, inPoint: 0, outPoint: 20, speed: 1 };
    const banner = makeBanner(6, 11);
    const cues: CaptionCue[] = [
      { id: "1", start: 0, end: 1.0, text: "End." },
    ];
    const draft = makeDraft([clip], cues, [banner]);

    fitBanner(draft);

    expect(banner.start).toBe(0);
    expect(banner.end).toBe(2);
  });

  it("clamps to max 4 seconds", () => {
    const clip = { assetId: "a", name: "c", duration: 20, width: 100, height: 100, hasAudio: true, inPoint: 0, outPoint: 20, speed: 1 };
    const banner = makeBanner(6, 11);
    const cues: CaptionCue[] = [
      { id: "1", start: 0, end: 9.0, text: "End." },
    ];
    const draft = makeDraft([clip], cues, [banner]);

    fitBanner(draft);

    expect(banner.start).toBe(0);
    expect(banner.end).toBe(4);
  });

  it("defaults to 3 seconds when no cues", () => {
    const clip = { assetId: "a", name: "c", duration: 20, width: 100, height: 100, hasAudio: true, inPoint: 0, outPoint: 20, speed: 1 };
    const banner = makeBanner(6, 11);
    const draft = makeDraft([clip], [], [banner]);

    fitBanner(draft);

    expect(banner.start).toBe(0);
    expect(banner.end).toBe(3);
  });

  it("does nothing if no banner", () => {
    const clip = { assetId: "a", name: "c", duration: 20, width: 100, height: 100, hasAudio: true, inPoint: 0, outPoint: 20, speed: 1 };
    const other = createTextOverlay("title", 0, 5);
    const draft = makeDraft([clip], [], [other]);
    const before = JSON.stringify(draft);

    fitBanner(draft);

    expect(JSON.stringify(draft)).toBe(before);
  });

  it("limits end to total timeline duration", () => {
    // Draft only 2.5s long
    const clip = { assetId: "a", name: "c", duration: 2.5, width: 100, height: 100, hasAudio: true, inPoint: 0, outPoint: 2.5, speed: 1 };
    const banner = makeBanner(0, 10);
    const cues: CaptionCue[] = [
      { id: "1", start: 0, end: 5.0, text: "End." },
    ];
    const draft = makeDraft([clip], cues, [banner]);

    fitBanner(draft);

    expect(banner.start).toBe(0);
    expect(banner.end).toBe(2.5);
  });
});

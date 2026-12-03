// @vitest-environment node
import { describe, it, expect } from "vitest";
import { timelineLoudness, soundAssetIds, type PeakData } from "@/lib/coach/timelineLoudness";
import type { VideoProject, Clip, MusicTrack } from "@/lib/models/project";

const makeProject = (clips: Clip[], music: MusicTrack | null = null): VideoProject => {
  return {
    id: "test",
    version: 1,
    name: "test",
    createdAt: 0,
    updatedAt: 0,
    formatId: "16:9",
    clips,
    cues: [],
    overlays: [],
    voiceovers: [],
    music,
    subtitleStyle: {
      presetId: "clean",
      sizeScale: 1,
      y: 0.72,
      x: 0.5,
      accentColor: null,
      textColor: null,
      highlight: true,
      uppercase: null,
      maxWidth: 0.86,
      speakerColors: false,
      emoji: null,
    },
    captions: { visible: true, showTranslated: false, sourceLanguage: "en", targetLanguage: "es" },
    safeZone: "none",
  } as unknown as VideoProject;
};

const makeClip = (id: string, assetId: string, duration: number, hasAudio: boolean, volume: number = 1, speed: number = 1, inPoint: number = 0, still: boolean = false): Clip => {
  return {
    id,
    assetId,
    name: id,
    duration,
    width: 100,
    height: 100,
    hasAudio,
    inPoint,
    outPoint: duration,
    speed,
    preservePitch: true,
    zoom: 1,
    pan: { x: 0, y: 0 },
    volume,
    background: "#000",
    transition: { type: "none", duration: 0 },
    still,
  } as unknown as Clip;
};

const makePeaks = (perSecond: number, value: number): PeakData => {
  const count = Math.ceil(perSecond * 10); // 10 seconds worth
  const peaks = new Uint8Array(count).fill(value);
  return { peaks, perSecond };
};

describe("timelineLoudness", () => {
  it("returns null for empty project", () => {
    const project = makeProject([]);
    expect(timelineLoudness(project, {})).toBeNull();
  });

  it("returns null if peaks are missing for a required asset", () => {
    const clip = makeClip("c1", "a1", 1, true);
    const project = makeProject([clip]);
    expect(timelineLoudness(project, {})).toBeNull();
  });

  it("calculates loudness for a silent clip followed by a loud clip", () => {
    // Clip 1: Silent, 1s long
    const clip1 = makeClip("c1", "a1", 1, false, 1, 1, 0, true);
    // Clip 2: Loud, 1s long, peak 255, volume 1
    const clip2 = makeClip("c2", "a2", 1, true, 1, 1, 0, false);
    
    const project = makeProject([clip1, clip2]);
    const peaks = {
      a2: makePeaks(10, 255),
    };
    
    // Step 0.5s. Length 2s. Bins: 0-0.5, 0.5-1.0, 1.0-1.5, 1.5-2.0
    // Bins 0 and 1 should be 0 (silent clip)
    // Bins 2 and 3 should be 1 (loud clip)
    
    const result = timelineLoudness(project, peaks, 0.5);
    expect(result).not.toBeNull();
    expect(result!.length).toBe(4);
    expect(result![0]).toBeCloseTo(0);
    expect(result![1]).toBeCloseTo(0);
    expect(result![2]).toBeCloseTo(1);
    expect(result![3]).toBeCloseTo(1);
  });

  it("maps source time correctly with speed", () => {
    // Clip: duration 2s, speed 2 -> timeline length 1s. Source time goes 0..2.
    // We want to check that at timeline t=0.5, source time is 1.0.
    // Let's make peaks vary: 0 at t=0, 255 at t=1.
    const clip = makeClip("c1", "a1", 2, true, 1, 2, 0, false);
    const project = makeProject([clip]);
    
    const perSecond = 10;
    const peaksArr = new Uint8Array(20); // 2 seconds
    peaksArr.fill(0, 0, 10); // 0..1s is 0
    peaksArr.fill(255, 10, 20); // 1..2s is 255
    
    const peaks = { a1: { peaks: peaksArr, perSecond } };
    
    // Step 0.5. Length 1s. Bins: 0-0.5, 0.5-1.0
    // Bin 0 (0-0.5): Source time 0..1. Peaks 0. Value 0.
    // Bin 1 (0.5-1.0): Source time 1..2. Peaks 255. Value 1.
    
    const result = timelineLoudness(project, peaks, 0.5);
    expect(result).not.toBeNull();
    expect(result![0]).toBeCloseTo(0);
    expect(result![1]).toBeCloseTo(1);
  });

  it("halves loudness with volume 0.5", () => {
    const clip = makeClip("c1", "a1", 1, true, 0.5, 1, 0, false);
    const project = makeProject([clip]);
    const peaks = { a1: makePeaks(10, 255) };
    
    const result = timelineLoudness(project, peaks, 0.5);
    expect(result).not.toBeNull();
    expect(result![0]).toBeCloseTo(0.5);
  });

  it("adds music loudness over a silent clip", () => {
    const clip = makeClip("c1", "a1", 1, false, 1, 1, 0, true);
    const music: MusicTrack = {
      assetId: "m1",
      name: "music",
      duration: 10,
      volume: 1,
      fadeIn: 0,
      fadeOut: 0,
      startOffset: 0,
      loop: false,
    };
    const project = makeProject([clip], music);
    
    const peaks = {
      m1: makePeaks(10, 255),
    };
    
    const result = timelineLoudness(project, peaks, 0.5);
    expect(result).not.toBeNull();
    expect(result![0]).toBeCloseTo(1);
  });

  it("soundAssetIds returns distinct asset ids for clips with audio and music", () => {
    const clip1 = makeClip("c1", "a1", 1, false, 1, 1, 0, true);
    const clip2 = makeClip("c2", "a2", 1, true, 1, 1, 0, false);
    const clip3 = makeClip("c3", "a3", 1, true, 1, 1, 0, false);
    // clip3 has a replacement audio asset
    (clip3 as unknown as Record<string, unknown>).audioAssetId = "a3-repl";
    const music: MusicTrack = {
      assetId: "m1",
      name: "music",
      duration: 10,
      volume: 1,
      fadeIn: 0,
      fadeOut: 0,
      startOffset: 0,
      loop: false,
    };
    const project = makeProject([clip1, clip2, clip3], music);
    const ids = soundAssetIds(project);
    expect(ids).toContain("a2");
    expect(ids).toContain("a3-repl");
    expect(ids).toContain("m1");
    expect(ids).not.toContain("a1");
    expect(ids).not.toContain("a3");
  });

  it("still clip with audioAssetId contributes loudness even if hasAudio is false", () => {
    // Still clip, hasAudio false, but has audioAssetId "a9"
    const clip = makeClip("c1", "a1", 1, false, 1, 1, 0, true);
    (clip as unknown as Record<string, unknown>).audioAssetId = "a9";
    
    const project = makeProject([clip]);
    const peaks = {
      a9: makePeaks(10, 255),
    };
    
    const result = timelineLoudness(project, peaks, 0.5);
    expect(result).not.toBeNull();
    expect(result![0]).toBeCloseTo(1);
  });
});

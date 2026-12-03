import { describe, it, expect } from "vitest";
import type { VideoProject, Clip } from "@/lib/models/project";
import {
  timelinePieces,
  pieceAtTime,
  soundSpans,
  captionSpans,
  wordSpans,
  musicSpans,
  rulerTicks,
  timeAtX,
  maxZoom,
} from "@/lib/chat/timelineModel";

function makeClip(overrides: Partial<Clip> = {}): Clip {
  return {
    id: "c1",
    assetId: "a1",
    name: "Clip 1",
    duration: 10,
    width: 1920,
    height: 1080,
    hasAudio: true,
    inPoint: 0,
    outPoint: 10,
    speed: 1,
    preservePitch: true,
    zoom: 1,
    pan: { x: 0, y: 0 },
    volume: 1,
    background: "#000",
    transition: { type: "none", duration: 0.5 },
    ...overrides,
  };
}

function makeProject(overrides: Partial<VideoProject> = {}): VideoProject {
  return {
    id: "p1",
    version: 1,
    name: "Test",
    createdAt: 0,
    updatedAt: 0,
    formatId: "16:9",
    clips: [],
    cues: [],
    overlays: [],
    voiceovers: [],
    music: null,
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
    ...overrides,
  };
}

describe("timelinePieces", () => {
  it("numbers clips and uses layout times", () => {
    const c1 = makeClip({ id: "c1", name: "First", inPoint: 0, outPoint: 5 });
    const c2 = makeClip({ id: "c2", name: "Second", inPoint: 0, outPoint: 5 });
    const project = makeProject({ clips: [c1, c2] });
    const pieces = timelinePieces(project);
    expect(pieces).toHaveLength(2);
    expect(pieces[0].number).toBe(1);
    expect(pieces[0].name).toBe("First");
    expect(pieces[0].start).toBe(0);
    expect(pieces[0].end).toBe(5);
    expect(pieces[1].number).toBe(2);
    expect(pieces[1].start).toBe(5);
    expect(pieces[1].end).toBe(10);
  });
});

describe("pieceAtTime", () => {
  it("returns the last piece starting at or before t", () => {
    const c1 = makeClip({ id: "c1", inPoint: 0, outPoint: 5 });
    const c2 = makeClip({ id: "c2", inPoint: 0, outPoint: 5 });
    const project = makeProject({ clips: [c1, c2] });
    const pieces = timelinePieces(project);
    
    expect(pieceAtTime(pieces, 0)?.clipId).toBe("c1");
    expect(pieceAtTime(pieces, 4.9)?.clipId).toBe("c1");
    expect(pieceAtTime(pieces, 5)?.clipId).toBe("c2");
    expect(pieceAtTime(pieces, 10)?.clipId).toBe("c2");
    expect(pieceAtTime(pieces, -1)?.clipId).toBe("c1");
    expect(pieceAtTime(pieces, 20)?.clipId).toBe("c2");
    expect(pieceAtTime([], 5)).toBeNull();
  });
});

describe("soundSpans", () => {
  it("includes only clips with audio and not still", () => {
    const c1 = makeClip({ id: "c1", hasAudio: true, still: false, audioAssetId: null });
    const c2 = makeClip({ id: "c2", hasAudio: false, still: false });
    const c3 = makeClip({ id: "c3", hasAudio: true, still: true });
    const c4 = makeClip({ id: "c4", hasAudio: true, still: false, audioAssetId: "audio-4" });
    
    const project = makeProject({ clips: [c1, c2, c3, c4] });
    const pieces = timelinePieces(project);
    const spans = soundSpans(pieces);
    
    expect(spans).toHaveLength(2);
    expect(spans[0].clipId).toBe("c1");
    expect(spans[0].assetId).toBe("a1"); // default assetId
    expect(spans[1].clipId).toBe("c4");
    expect(spans[1].assetId).toBe("audio-4"); // preferred audioAssetId
  });
});

describe("captionSpans", () => {
  it("sorts cues by start", () => {
    const project = makeProject({
      cues: [
        { id: "q2", start: 5, end: 10, text: "Second" },
        { id: "q1", start: 0, end: 5, text: "First" },
      ],
    });
    const spans = captionSpans(project);
    expect(spans[0].id).toBe("q1");
    expect(spans[1].id).toBe("q2");
  });
});

describe("wordSpans", () => {
  it("collapses whitespace and filters blank text", () => {
    const project = makeProject({
      overlays: [
        {
          id: "o1",
          kind: "text",
          variant: "title",
          text: "  Hello   World  ",
          start: 0,
          end: 1,
          x: 0.5,
          y: 0.5,
          fontSize: 0.1,
          fontFamily: "inter",
          color: "#fff",
          background: null,
          bold: false,
          italic: false,
          align: "center",
          opacity: 1,
          rotation: 0,
          maxWidth: 1,
        },
        {
          id: "o2",
          kind: "text",
          variant: "title",
          text: "   ",
          start: 1,
          end: 2,
          x: 0.5,
          y: 0.5,
          fontSize: 0.1,
          fontFamily: "inter",
          color: "#fff",
          background: null,
          bold: false,
          italic: false,
          align: "center",
          opacity: 1,
          rotation: 0,
          maxWidth: 1,
        },
      ],
    });
    const spans = wordSpans(project);
    expect(spans).toHaveLength(1);
    expect(spans[0].words).toBe("Hello World");
  });
});

describe("musicSpans", () => {
  it("returns null when no music", () => {
    const project = makeProject({ music: null });
    expect(musicSpans(project, 10)).toBeNull();
  });

  it("cuts spans at duration and adjusts 'to'", () => {
    const project = makeProject({
      music: {
        assetId: "m1",
        name: "Song",
        duration: 100,
        volume: 0.5,
        fadeIn: 0,
        fadeOut: 0,
        startOffset: 0,
        loop: false,
      },
    });
    // Music plays from 0 to 100 in file time. Project duration is 10.
    // Span should be 0-10 project time, 0-10 file time.
    const info = musicSpans(project, 10);
    expect(info).not.toBeNull();
    expect(info!.spans).toHaveLength(1);
    expect(info!.spans[0].start).toBe(0);
    expect(info!.spans[0].end).toBe(10);
    expect(info!.spans[0].from).toBe(0);
    expect(info!.spans[0].to).toBe(10);
  });
});

describe("rulerTicks", () => {
  it("returns empty for invalid inputs", () => {
    expect(rulerTicks(0, 100)).toEqual([]);
    expect(rulerTicks(10, 0)).toEqual([]);
  });

  it("steps by 5 for 52s / 1040px", () => {
    // 52s, 1040px. 
    // step 1: 1/52 * 1040 = 20 < 56
    // step 2: 2/52 * 1040 = 40 < 56
    // step 5: 5/52 * 1040 = 100 >= 56. So step is 5.
    const ticks = rulerTicks(52, 1040);
    expect(ticks[0].label).toBe("0:00");
    expect(ticks[1].label).toBe("0:05");
    expect(ticks[1].t).toBe(5);
  });
});

describe("timeAtX", () => {
  it("clamps to 0..duration", () => {
    expect(timeAtX(-10, 100, 10)).toBe(0);
    expect(timeAtX(200, 100, 10)).toBe(10);
    expect(timeAtX(50, 100, 10)).toBe(5);
    expect(timeAtX(50, 0, 10)).toBe(0);
  });
});

describe("maxZoom", () => {
  it("calculates max zoom", () => {
    expect(maxZoom(1000)).toBe(8); // 1000*8 = 8000 <= 12000
    expect(maxZoom(4000)).toBe(3); // 4000*3 = 12000 <= 12000, 4000*4 = 16000 > 12000
    expect(maxZoom(20000)).toBe(1); // 20000*1 = 20000 > 12000, so 1
    expect(maxZoom(0)).toBe(1);
  });
});

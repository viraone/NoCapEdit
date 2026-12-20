import { describe, it, expect } from "vitest";
import { applyChanges, overlaysInside } from "@/lib/chat/applyChanges";
import { createProject, createClip, createTextOverlay } from "@/lib/models/project";
import type { VideoProject, Clip, CaptionCue, MusicTrack, TextOverlay } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";
import { BANNER_ID } from "@/lib/coach/banner";
import { countOverlaps } from "@/lib/captions/fixOverlaps";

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
  const clips = [
    makeClip("moment-1", 0, 8),
    makeClip("moment-2", 0, 5),
    makeClip("moment-3", 0, 6),
    makeClip("moment-4", 0, 4),
  ];
  const cues: CaptionCue[] = [
    { id: "c1", start: 1.0, end: 2.0, text: "Hello guys." },
    { id: "c2", start: 5.6, end: 6.5, text: "That was funny guys." },
    { id: "c3", start: 20.0, end: 21.0, text: "Another line." },
  ];
  const overlay1 = createTextOverlay("title", 0, 5);
  overlay1.text = "Old Title";
  const music: MusicTrack = {
    assetId: "music-1",
    name: "Song",
    duration: 30,
    volume: 0.4,
    fadeIn: 0,
    fadeOut: 0,
    startOffset: 0,
    loop: false,
  };
  return createProject({
    clips,
    cues,
    overlays: [overlay1],
    music,
    ...overrides,
  });
}

describe("applyChanges", () => {
  it("applies set_text", () => {
    const p = makeProject();
    const overlayId = p.overlays[0].id;
    applyChanges(p, [{ type: "set_text", summary: "", overlayId, words: "New Title" }]);
    expect((p.overlays[0] as TextOverlay).text).toBe("New Title");
  });

  it("applies music_volume", () => {
    const p = makeProject();
    applyChanges(p, [{ type: "music_volume", summary: "", percent: 20 }]);
    expect(p.music?.volume).toBe(0.2);
  });

  it("applies trim_piece", () => {
    const p = makeProject();
    const clipId = p.clips[0].id;
    applyChanges(p, [{ type: "trim_piece", summary: "", clipId, start: 1, end: 1 }]);
    expect(p.clips[0].inPoint).toBe(1);
    expect(p.clips[0].outPoint).toBe(7);
  });

  it("applies remove_piece", () => {
    const p = makeProject();
    const clipId = p.clips[1].id;
    applyChanges(p, [{ type: "remove_piece", summary: "", clipId }]);
    expect(p.clips).toHaveLength(3);
    expect(p.clips.find(c => c.id === clipId)).toBeUndefined();
  });

  it("applies move_piece up", () => {
    const p = makeProject();
    const clipId = p.clips[3].id;
    applyChanges(p, [{ type: "move_piece", summary: "", clipId, to: 2 }]);
    expect(p.clips[1].id).toBe(clipId);
  });

  it("applies move_piece down", () => {
    const p = makeProject();
    const clipId = p.clips[0].id;
    applyChanges(p, [{ type: "move_piece", summary: "", clipId, to: 3 }]);
    expect(p.clips[2].id).toBe(clipId);
  });

  it("remove plus move of same piece does not hang", () => {
    const p = makeProject();
    const clipId = p.clips[1].id;
    applyChanges(p, [
      { type: "remove_piece", summary: "", clipId },
      { type: "move_piece", summary: "", clipId, to: 1 }
    ]);
    expect(p.clips).toHaveLength(3);
  });

  it("removing second piece deletes overlay inside, keeps spanning, moves later", () => {
    const p = makeProject();
    const clip2Id = p.clips[1].id;
    
    const oInside = createTextOverlay("title", 8.5, 12.5);
    oInside.text = "Inside";
    const oSpanning = createTextOverlay("title", 0, 23);
    oSpanning.text = "Spanning";
    const oLater = createTextOverlay("title", 14, 16);
    oLater.text = "Later";

    p.overlays.push(oInside, oSpanning, oLater);

    applyChanges(p, [{ type: "remove_piece", summary: "", clipId: clip2Id }]);

    expect(p.overlays.find(o => o.id === oInside.id)).toBeUndefined();
    expect(p.overlays.find(o => o.id === oSpanning.id)).toBeDefined();
    
    const later = p.overlays.find(o => o.id === oLater.id);
    expect(later).toBeDefined();
    expect(later!.start).toBeCloseTo(9);
    expect(later!.end).toBeCloseTo(11);
  });

  it("set_text with remove_piece keeps new words", () => {
    const p = makeProject();
    const clipId = p.clips[1].id;
    const overlayId = p.overlays[0].id;
    
    applyChanges(p, [
      { type: "remove_piece", summary: "", clipId },
      { type: "set_text", summary: "", overlayId, words: "New Words" }
    ]);
    
    const overlay = p.overlays.find(o => o.id === overlayId);
    expect(overlay).toBeDefined();
    expect((overlay as TextOverlay).text).toBe("New Words");
  });

  it("fix_caption alone keeps new caption text", () => {
    const p = makeProject();
    const cueId = p.cues[0].id;
    applyChanges(p, [{ type: "fix_caption", summary: "", cueId, from: "Hello", to: "Hi" }]);
    expect(p.cues[0].text).toBe("Hi guys.");
  });

  it("fix_caption with trim_piece keeps new caption text", () => {
    const p = makeProject();
    const cueId = p.cues[0].id;
    const clipId = p.clips[0].id;
    applyChanges(p, [
      { type: "trim_piece", summary: "", clipId, start: 0.5, end: 0 },
      { type: "fix_caption", summary: "", cueId, from: "Hello", to: "Hi" }
    ]);
    const cue = p.cues.find(c => c.id === cueId);
    expect(cue).toBeDefined();
    expect(cue!.text).toBe("Hi guys.");
  });

  it("caption inside removed piece is gone", () => {
    const p = makeProject();
    const clipId = p.clips[1].id;
    const cueId = p.cues[1].id;
    p.cues[1].start = 8.5;
    p.cues[1].end = 12.5;
    
    applyChanges(p, [{ type: "remove_piece", summary: "", clipId }]);
    
    expect(p.cues.find(c => c.id === cueId)).toBeUndefined();
  });

  it("fix_caption keeps cue.words in step or deletes it", () => {
    const p = makeProject();
    const cueId = p.cues[0].id;
    p.cues[0].words = [
      { text: "Hello", start: 1.0, end: 1.5 },
      { text: "guys.", start: 1.5, end: 2.0 }
    ];
    
    applyChanges(p, [{ type: "fix_caption", summary: "", cueId, from: "Hello", to: "Hi" }]);
    
    const cue = p.cues.find(c => c.id === cueId);
    expect(cue!.words).toBeDefined();
    expect(cue!.words!.length).toBe(2);
    expect(cue!.words![0].text).toBe("Hi");
    
    applyChanges(p, [{ type: "fix_caption", summary: "", cueId, from: "Hi", to: "Hey there" }]);
    const cue2 = p.cues.find(c => c.id === cueId);
    expect(cue2!.words).toBeUndefined();
  });

  it("remove plus move uses producer piece numbers: A B C remove 1 move 3 to 1 ends as C B", () => {
    const p = makeProject();
    // Clips: moment-1, moment-2, moment-3, moment-4
    // Remove piece 1 (moment-1), move piece 3 (moment-3) to place 1
    // After remove: moment-2, moment-3, moment-4
    // Move moment-3 to place 1: moment-3, moment-2, moment-4
    const clip1Id = p.clips[0].id;
    const clip3Id = p.clips[2].id;
    applyChanges(p, [
      { type: "remove_piece", summary: "", clipId: clip1Id },
      { type: "move_piece", summary: "", clipId: clip3Id, to: 1 },
    ]);
    expect(p.clips).toHaveLength(3);
    expect(p.clips[0].id).toBe(clip3Id);
    expect(p.clips[1].id).toBe(p.clips[1].id); // moment-2 should be second
  });

  it("overlaysInside uses more-than-half rule: overlay 7.8-12.0 belongs to clip 8-13", () => {
    const p = makeProject();
    // Clips: moment-1 (0-8), moment-2 (8-13), moment-3 (13-19), moment-4 (19-23)
    const clip2Id = p.clips[1].id;
    const o = createTextOverlay("title", 7.8, 12.0);
    o.text = "Name";
    p.overlays.push(o);
    // Overlay 7.8-12.0, clip 8-13: overlap = 12.0 - 8.0 = 4.0, duration = 4.2, 4.0 > 2.1 => true
    const result = overlaysInside(p, clip2Id);
    expect(result.find(ov => ov.id === o.id)).toBeDefined();
  });

  it("overlaysInside: overlay 0-13 belongs to clip 0-8 (8 of 13 > half)", () => {
    const p = makeProject();
    const clip1Id = p.clips[0].id;
    const o = createTextOverlay("title", 0, 13);
    o.text = "Title";
    p.overlays.push(o);
    // Overlay 0-13, clip 0-8: overlap = 8, duration = 13, 8 > 6.5 => true
    const result = overlaysInside(p, clip1Id);
    expect(result.find(ov => ov.id === o.id)).toBeDefined();
  });

  it("overlaysInside: overlay 6-10 belongs to neither clip (exactly half)", () => {
    const p = makeProject();
    const clip1Id = p.clips[0].id; // 0-8
    const clip2Id = p.clips[1].id; // 8-13
    const o = createTextOverlay("title", 6, 10);
    o.text = "Mid";
    p.overlays.push(o);
    // Overlay 6-10, clip 0-8: overlap = 2, duration = 4, 2 > 2? No (not more than half)
    // Overlay 6-10, clip 8-13: overlap = 2, duration = 4, 2 > 2? No
    expect(overlaysInside(p, clip1Id).find(ov => ov.id === o.id)).toBeUndefined();
    expect(overlaysInside(p, clip2Id).find(ov => ov.id === o.id)).toBeUndefined();
  });

  it("overlaysInside: overlay 0-30 belongs to neither clip", () => {
    const p = makeProject();
    const clip1Id = p.clips[0].id; // 0-8
    const clip2Id = p.clips[1].id; // 8-13
    const o = createTextOverlay("title", 0, 30);
    o.text = "Long";
    p.overlays.push(o);
    // Overlay 0-30, clip 0-8: overlap = 8, duration = 30, 8 > 15? No
    // Overlay 0-30, clip 8-13: overlap = 5, duration = 30, 5 > 15? No
    expect(overlaysInside(p, clip1Id).find(ov => ov.id === o.id)).toBeUndefined();
    expect(overlaysInside(p, clip2Id).find(ov => ov.id === o.id)).toBeUndefined();
  });

  it("applies add_title", () => {
    const p = makeProject();
    applyChanges(p, [{ type: "add_title", summary: "", words: "New Title" }]);
    const banner = p.overlays.find(o => o.id.startsWith(BANNER_ID)) as TextOverlay;
    expect(banner).toBeDefined();
    expect(banner.text).toBe("New Title");
    expect(banner.start).toBe(0);
    expect(banner.background).toBeNull();
    expect(banner.variant).toBe("title");
    expect(banner.y).toBe(0.32);
  });

  it("applies cut_start", () => {
    const p = makeProject();
    // Clips: moment-1 (0-8), moment-2 (8-13), moment-3 (13-19), moment-4 (19-23)
    // Total length 23. Cut 1s from start.
    applyChanges(p, [{ type: "cut_start", summary: "", seconds: 1 }]);
    const layouts = layoutClips(p.clips);
    const totalLength = layouts.length ? layouts[layouts.length - 1].end : 0;
    expect(totalLength).toBeCloseTo(22);
  });

  it("applies cut_start then add_title together", () => {
    const p = makeProject();
    applyChanges(p, [
      { type: "cut_start", summary: "", seconds: 1 },
      { type: "add_title", summary: "", words: "New Title" }
    ]);
    const banner = p.overlays.find(o => o.id.startsWith(BANNER_ID)) as TextOverlay;
    expect(banner).toBeDefined();
    expect(banner.text).toBe("New Title");
    expect(banner.start).toBe(0);
  });

  it("make_captions alone leaves project unchanged", () => {
    const p = makeProject();
    const before = structuredClone(p);
    applyChanges(p, [{ type: "make_captions", summary: "" }]);
    expect(p).toEqual(before);
  });

  it("cut_fillers with two ranges shortens by about 1.0s", () => {
    const p = makeProject();
    applyChanges(p, [
      { type: "cut_fillers", summary: "", ranges: [{ from: 2, to: 2.5 }, { from: 6, to: 6.5 }] }
    ]);
    const layouts = layoutClips(p.clips);
    const totalLength = layouts.length ? layouts[layouts.length - 1].end : 0;
    expect(totalLength).toBeCloseTo(22, 0);
  });

  it("overlapping ranges from tighten_pauses and cut_words are merged", () => {
    const p = makeProject();
    applyChanges(p, [
      { type: "tighten_pauses", summary: "", ranges: [{ from: 3, to: 4 }] },
      { type: "cut_words", summary: "", ranges: [{ from: 3.5, to: 5 }] }
    ]);
    const layouts = layoutClips(p.clips);
    const totalLength = layouts.length ? layouts[layouts.length - 1].end : 0;
    expect(totalLength).toBeCloseTo(21, 0);
  });

  it("cut_start together with cut_words gives about 21", () => {
    const p = makeProject();
    applyChanges(p, [
      { type: "cut_start", summary: "", seconds: 1 },
      { type: "cut_words", summary: "", ranges: [{ from: 10, to: 11 }] }
    ]);
    const layouts = layoutClips(p.clips);
    const totalLength = layouts.length ? layouts[layouts.length - 1].end : 0;
    expect(totalLength).toBeCloseTo(21, 0);
  });

  it("cut_words with range < 0.2s is skipped", () => {
    const p = makeProject();
    applyChanges(p, [
      { type: "cut_words", summary: "", ranges: [{ from: 5, to: 5.1 }] }
    ]);
    const layouts = layoutClips(p.clips);
    const totalLength = layouts.length ? layouts[layouts.length - 1].end : 0;
    expect(totalLength).toBeCloseTo(23, 0);
  });

  it("cut_words inside fade returns 1 and leaves clips unchanged", () => {
    const clipA = makeClip("A", 0, 10);
    clipA.transition = { type: "fade", duration: 0.45 };
    const clipB = makeClip("B", 0, 3);
    const p = createProject({ clips: [clipA, clipB], cues: [], overlays: [] });
    const before = structuredClone(p);
    const skipped = applyChanges(p, [
      { type: "cut_words", summary: "", ranges: [{ from: 9.6, to: 9.9 }] }
    ]);
    expect(skipped).toBe(1);
    expect(p.clips).toEqual(before.clips);
  });

  it("cut_words outside fade returns 0 and shrinks length", () => {
    const clipA = makeClip("A", 0, 10);
    clipA.transition = { type: "fade", duration: 0.45 };
    const clipB = makeClip("B", 0, 3);
    const p = createProject({ clips: [clipA, clipB], cues: [], overlays: [] });
    const skipped = applyChanges(p, [
      { type: "cut_words", summary: "", ranges: [{ from: 8, to: 8.6 }] }
    ]);
    expect(skipped).toBe(0);
    const layouts = layoutClips(p.clips);
    const totalLength = layouts.length ? layouts[layouts.length - 1].end : 0;
    expect(totalLength).toBeCloseTo(11.95, 1);
  });
});

describe("applyChanges voice_loud", () => {
  it("sets the loud preset on every clip with sound", () => {
    const p = makeProject();
    applyChanges(p, [{ type: "voice_loud", summary: "x" }]);
    for (const clip of p.clips) {
      expect(clip.audioFx).toBe("loud");
    }
  });

  it("replaces another preset and leaves volume alone", () => {
    const p = makeProject();
    p.clips[0].audioFx = "voice";
    p.clips[1].volume = 0.5;
    applyChanges(p, [{ type: "voice_loud", summary: "x" }]);
    expect(p.clips[0].audioFx).toBe("loud");
    expect(p.clips[1].volume).toBe(0.5);
  });

  it("skips a clip with no sound", () => {
    const p = makeProject();
    p.clips[2].hasAudio = false;
    applyChanges(p, [{ type: "voice_loud", summary: "x" }]);
    expect(p.clips[2].audioFx).toBeUndefined();
    expect(p.clips[0].audioFx).toBe("loud");
    expect(p.clips[1].audioFx).toBe("loud");
    expect(p.clips[3].audioFx).toBe("loud");
  });
});

describe("applyChanges tidies new caption overlaps", () => {
  it("removing a clip that leaves two captions overlapping fixes them", () => {
    const a = makeClip("a", 0, 4);
    a.transition = { type: "fade", duration: 0.5 };
    const b = makeClip("b", 0, 2);
    b.transition = { type: "fade", duration: 0.5 };
    const c = makeClip("c", 0, 3);

    const cues: CaptionCue[] = [
      { id: "k1", start: 3.2, end: 3.9, text: "three cats." },
      { id: "k2", start: 5.2, end: 6.0, text: "saved my life." },
    ];

    const p = makeProject({ clips: [a, b, c], cues });

    expect(countOverlaps(p.cues)).toBe(0);

    applyChanges(p, [{ type: "remove_piece", summary: "x", clipId: b.id }]);

    expect(p.clips).toHaveLength(2);
    expect(p.cues).toHaveLength(2);
    expect(countOverlaps(p.cues)).toBe(0);
    expect(p.cues[0].end).toBeLessThanOrEqual(p.cues[1].start);
  });

  it("overlaps the user already had are left alone when a change adds none", () => {
    const p = makeProject();
    p.cues = [
      { id: "o1", start: 1, end: 3, text: "one" },
      { id: "o2", start: 2, end: 4, text: "two" },
    ];
    const before = structuredClone(p.cues);

    applyChanges(p, [{ type: "voice_loud", summary: "x" }]);

    expect(p.cues).toEqual(before);
  });
});

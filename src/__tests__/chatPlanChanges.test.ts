import { describe, it, expect } from "vitest";
import { planChanges, videoPrint } from "@/lib/chat/planChanges";
import { createProject, createClip, createTextOverlay } from "@/lib/models/project";
import type { VideoProject, Clip, CaptionCue, MusicTrack } from "@/lib/models/project";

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
  const overlay = createTextOverlay("title", 0, 5);
  overlay.text = "Old Title";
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
    overlays: [overlay],
    music,
    ...overrides,
  });
}

describe("planChanges", () => {
  it("accepts remove_piece", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "remove_piece", piece: 1 }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("remove_piece");
    expect(plan.changes[0].summary).toBe('Remove piece 1 "moment-1" (8.0 s) and its words on screen: "Old Title"');
    expect(plan.refused).toHaveLength(0);
  });

  it("refuses remove_piece for invalid piece number", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "remove_piece", piece: 99 }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("refuses removing the same piece twice", () => {
    const p = makeProject();
    const plan = planChanges(p, [
      { type: "remove_piece", piece: 1 },
      { type: "remove_piece", piece: 1 },
    ]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.refused).toHaveLength(1);
  });

  it("refuses removing every piece", () => {
    const p = makeProject({ clips: [makeClip("a", 0, 1)] });
    const plan = planChanges(p, [{ type: "remove_piece", piece: 1 }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("accepts move_piece", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "move_piece", piece: 4, to: 2 }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("move_piece");
    expect(plan.changes[0].summary).toBe('Move "moment-4" from place 4 to place 2');
    expect(plan.refused).toHaveLength(0);
  });

  it("refuses move_piece with out of range to", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "move_piece", piece: 1, to: 99 }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("refuses move_piece when to equals piece", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "move_piece", piece: 2, to: 2 }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("refuses move_piece when piece is being removed", () => {
    const p = makeProject();
    const plan = planChanges(p, [
      { type: "remove_piece", piece: 1 },
      { type: "move_piece", piece: 1, to: 2 },
    ]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.refused).toHaveLength(1);
  });

  it("accepts trim_piece start only", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "trim_piece", piece: 1, start: 0.5 }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("trim_piece");
    expect(plan.changes[0].summary).toBe('Shorten "moment-1": 0.5 s off the start');
    expect(plan.refused).toHaveLength(0);
  });

  it("accepts trim_piece end only", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "trim_piece", piece: 1, end: 1.0 }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].summary).toBe('Shorten "moment-1": 1.0 s off the end');
  });

  it("accepts trim_piece both", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "trim_piece", piece: 1, start: 0.5, end: 1.0 }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].summary).toBe('Shorten "moment-1": 0.5 s off the start and 1.0 s off the end');
  });

  it("refuses trim_piece with negative values", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "trim_piece", piece: 1, start: -1 }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("refuses trim_piece with both zero", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "trim_piece", piece: 1, start: 0, end: 0 }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("refuses trim_piece leaving less than 0.5s", () => {
    const p = makeProject({ clips: [makeClip("short", 0, 1)] });
    const plan = planChanges(p, [{ type: "trim_piece", piece: 1, start: 0.6 }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("refuses second trim of same piece", () => {
    const p = makeProject();
    const plan = planChanges(p, [
      { type: "trim_piece", piece: 1, start: 0.5 },
      { type: "trim_piece", piece: 1, end: 0.5 },
    ]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.refused).toHaveLength(1);
  });

  it("accepts set_text", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "set_text", text: "T1", words: "New Title" }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("set_text");
    expect(plan.changes[0].summary).toBe('Words on screen: "Old Title" becomes "New Title"');
    expect(plan.refused).toHaveLength(0);
  });

  it("refuses set_text with unknown reference", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "set_text", text: "T99", words: "Hi" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("refuses set_text with empty words", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "set_text", text: "T1", words: "   " }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("refuses set_text with unclean words", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "set_text", text: "T1", words: "fuck" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("accepts music_volume", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "music_volume", percent: 20 }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("music_volume");
    expect(plan.changes[0].summary).toBe("Music volume 40% to 20%");
    expect(plan.refused).toHaveLength(0);
  });

  it("refuses music_volume when no music", () => {
    const p = makeProject({ music: null });
    const plan = planChanges(p, [{ type: "music_volume", percent: 20 }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("refuses music_volume out of range", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "music_volume", percent: 150 }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("accepts fix_caption", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "fix_caption", at: "0:05.6", from: "guys.", to: "folks." }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("fix_caption");
    expect(plan.changes[0].summary).toBe('Caption at 0:05.6: "guys." becomes "folks."');
    expect(plan.refused).toHaveLength(0);
  });

  it("refuses fix_caption with bad time", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "fix_caption", at: "bad", from: "guys.", to: "folks." }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("refuses fix_caption with no match", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "fix_caption", at: "0:05.6", from: "xyz", to: "abc" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("refuses fix_caption with empty to", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "fix_caption", at: "0:05.6", from: "guys.", to: "" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("refuses fix_caption when from is clean but to is not", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "fix_caption", at: "0:05.6", from: "guys.", to: "fuck" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("refuses fix_caption with empty from", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "fix_caption", at: "0:05.6", from: "", to: "folks" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("refuses fix_caption with whitespace-only from", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "fix_caption", at: "0:05.6", from: "   ", to: "folks" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("refuses unknown type", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "unknown" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toBe("It suggested something that is not possible here yet.");
  });

  it("only processes first 20 entries", () => {
    const p = makeProject();
    const raw = Array.from({ length: 25 }, () => ({ type: "remove_piece", piece: 1 }));
    const plan = planChanges(p, raw);
    // First one succeeds, rest are refused (same piece removed twice)
    expect(plan.changes).toHaveLength(1);
    expect(plan.refused).toHaveLength(19); // 20 entries processed, 1 accepted, 19 refused
  });

  it("sequential fix_caption: second entry matched against simulated text, refused if no match", () => {
    const p = makeProject();
    // Caption c1: "Hello guys."
    // Entry 1: Hello -> Hi  => simulated text becomes "Hi guys."
    // Entry 2: Hello -> Hey => "Hello" not in "Hi guys." => refused
    const plan = planChanges(p, [
      { type: "fix_caption", at: "0:01.0", from: "Hello", to: "Hi" },
      { type: "fix_caption", at: "0:01.0", from: "Hello", to: "Hey" },
    ]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toContain("No caption says");
  });

  it("sequential fix_caption: different from values both match", () => {
    const p = makeProject();
    // Caption c1: "Hello guys."
    // Entry 1: Hello -> Hi  => simulated text becomes "Hi guys."
    // Entry 2: World -> Earth => "World" not in any caption => refused
    // Actually let's use a caption that has both words. Let me adjust.
    // Use cue c2: "That was funny guys." at 5.6
    // Entry 1: That -> This => simulated "This was funny guys."
    // Entry 2: funny -> hilarious => "funny" still in simulated text => accepted
    const plan = planChanges(p, [
      { type: "fix_caption", at: "0:05.6", from: "That", to: "This" },
      { type: "fix_caption", at: "0:05.6", from: "funny", to: "hilarious" },
    ]);
    expect(plan.changes).toHaveLength(2);
    expect(plan.refused).toHaveLength(0);
  });

  it("fix_caption across two captions", () => {
    const p = makeProject({
      cues: [
        { id: "c1", start: 24.1, end: 25.9, text: "every day in the last" },
        { id: "c2", start: 25.9, end: 27.0, text: "14 months which is" },
      ],
    });
    const plan = planChanges(p, [{ type: "fix_caption", at: "0:26", from: "in the last 14 months", to: "and it lasted 14 months" }]);
    expect(plan.refused).toHaveLength(0);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("fix_caption");
    expect((plan.changes[0] as { cueId: string }).cueId).toBe("c1");
    expect((plan.changes[0] as { from: string }).from).toBe("in the last");
    expect((plan.changes[0] as { to: string }).to).toBe("and it lasted");
  });

  it("fix_caption no match reports nearby captions", () => {
    const p = makeProject({
      cues: [
        { id: "c1", start: 24.1, end: 25.9, text: "every day in the last" },
        { id: "c2", start: 25.9, end: 27.0, text: "14 months which is" },
      ],
    });
    const plan = planChanges(p, [{ type: "fix_caption", at: "0:26", from: "in the past 14 months", to: "and it lasted 14 months" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toBe('No caption says "in the past 14 months". Around 0:26 the captions say: "14 months which is".');
  });

  it("accepts add_title", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "add_title", words: "My Title" }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("add_title");
    expect(plan.changes[0].summary).toBe('Put the words "My Title" on screen for the first 5 seconds');
    expect(plan.refused).toHaveLength(0);
  });

  it("refuses add_title with empty words", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "add_title", words: "   " }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toBe("Words are empty or too long.");
  });

  it("refuses add_title with 61 chars", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "add_title", words: "a".repeat(61) }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toBe("Words are empty or too long.");
  });

  it("set_text with no text overlays behaves like add_title", () => {
    const p = makeProject({ overlays: [] });
    const plan = planChanges(p, [{ type: "set_text", text: "T1", words: "PC Literature Gone Wrong" }]);
    expect(plan.refused).toHaveLength(0);
    expect(plan.changes).toHaveLength(1);
    const expected = planChanges(p, [{ type: "add_title", words: "PC Literature Gone Wrong" }]);
    expect(plan.changes[0].type).toBe(expected.changes[0].type);
    expect(plan.changes[0].summary).toBe(expected.changes[0].summary);
  });

  it("set_text with no text overlays and 70 chars is refused like add_title", () => {
    const p = makeProject({ overlays: [] });
    const words = "a".repeat(70);
    const plan = planChanges(p, [{ type: "set_text", text: "T1", words }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    const expected = planChanges(p, [{ type: "add_title", words }]);
    expect(plan.refused).toEqual(expected.refused);
  });

  it("set_text with a text overlay present is refused as unknown reference", () => {
    const p = makeProject({
      overlays: [
        {
          id: "t1",
          kind: "text",
          variant: "title",
          text: "Hello",
          start: 0,
          end: 5,
          x: 0.5,
          y: 0.22,
          fontSize: 0.05,
          fontFamily: "montserrat",
          color: "#ffffff",
          background: null,
          bold: true,
          italic: false,
          align: "center",
          opacity: 1,
          rotation: 0,
          maxWidth: 0.85,
        },
      ],
    });
    const plan = planChanges(p, [{ type: "set_text", text: "T5", words: "Hi" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toEqual(["Unknown text reference."]);
  });

  it("set_text with no text overlays and non-string words is refused", () => {
    const p = makeProject({ overlays: [] });
    const plan = planChanges(p, [{ type: "set_text", text: "T1", words: 5 }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
  });

  it("accepts cut_start 1.2", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "cut_start", seconds: 1.2 }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("cut_start");
    expect(plan.changes[0].summary).toContain("1.2");
    expect(plan.refused).toHaveLength(0);
  });

  it("cut_start summary without music track", () => {
    const p = makeProject({ music: null });
    const plan = planChanges(p, [{ type: "cut_start", seconds: 1.2 }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("cut_start");
    expect(plan.changes[0].summary).toBe("Cut the first 1.2 seconds. Everything after it moves earlier");
    expect(plan.refused).toHaveLength(0);
  });

  it("cut_start summary with music track", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "cut_start", seconds: 1.2 }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("cut_start");
    expect(plan.changes[0].summary).toBe("Cut the first 1.2 seconds. Everything after it moves earlier; music does not move with the cut");
    expect(plan.refused).toHaveLength(0);
  });

  it("refuses cut_start 0.1", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "cut_start", seconds: 0.1 }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toBe("Cut length must be between 0.2 and 60 seconds.");
  });

  it("accepts cut_start 29.9", () => {
    const p = makeProject({ clips: [makeClip("long", 0, 45)] });
    const plan = planChanges(p, [{ type: "cut_start", seconds: 29.9 }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("cut_start");
    expect((plan.changes[0] as { seconds: number }).seconds).toBe(29.9);
    expect(plan.changes[0].summary).toContain("Cut the first 29.9 seconds");
    expect(plan.refused).toHaveLength(0);
  });

  it("refuses cut_start 61", () => {
    const p = makeProject({ clips: [makeClip("long", 0, 45)] });
    const plan = planChanges(p, [{ type: "cut_start", seconds: 61 }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toContain("0.2 and 60 seconds");
  });

  it("refuses cut_start longer than total minus 1", () => {
    const p = makeProject({ clips: [makeClip("short", 0, 1.5)] });
    const plan = planChanges(p, [{ type: "cut_start", seconds: 1 }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toBe("That would cut almost the whole video.");
  });

  it("accepts make_captions when no cues", () => {
    const p = makeProject({ cues: [] });
    const plan = planChanges(p, [{ type: "make_captions" }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("make_captions");
    expect(plan.refused).toHaveLength(0);
  });

  it("refuses make_captions when cues exist", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "make_captions" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toBe("This video already has captions.");
  });

  it("make_captions with set_text keeps only make_captions and refuses the rest", () => {
    const p = makeProject({ cues: [] });
    const plan = planChanges(p, [
      { type: "set_text", text: "T1", words: "New Title" },
      { type: "make_captions" },
    ]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("make_captions");
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toBe("Other changes wait until the captions are ready. Ask again then.");
  });

  it("accepts cut_words for a phrase said once", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "cut_words", words: "Hello guys" }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("cut_words");
    expect((plan.changes[0] as { ranges: unknown[] }).ranges).toHaveLength(1);
    expect(plan.changes[0].summary).toContain("Hello guys");
    expect(plan.refused).toHaveLength(0);
  });

  it("refuses cut_words when phrase not found", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "cut_words", words: "xyz" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toContain("I could not find");
  });

  it("refuses cut_words when phrase said twice without at", () => {
    const p = makeProject({
      cues: [
        { id: "c1", start: 1.0, end: 2.0, text: "Hello guys." },
        { id: "c2", start: 5.0, end: 6.0, text: "Hello guys." },
      ],
    });
    const plan = planChanges(p, [{ type: "cut_words", words: "Hello guys" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toContain("Say where");
  });

  it("cut_words with at picks the nearer one", () => {
    const p = makeProject({
      cues: [
        { id: "c1", start: 1.0, end: 2.0, text: "Hello guys." },
        { id: "c2", start: 5.0, end: 6.0, text: "Hello guys." },
      ],
    });
    const plan = planChanges(p, [{ type: "cut_words", words: "Hello guys", at: "0:05.0" }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("cut_words");
    expect(plan.refused).toHaveLength(0);
  });

  it("refuses cut_words when no cues", () => {
    const p = makeProject({ cues: [] });
    const plan = planChanges(p, [{ type: "cut_words", words: "Hello" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toBe("There are no captions to search yet.");
  });

  it("accepts cut_fillers with um", () => {
    const p = makeProject({
      cues: [{ id: "c1", start: 1.0, end: 2.0, text: "Hello um guys." }],
    });
    const plan = planChanges(p, [{ type: "cut_fillers" }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("cut_fillers");
    expect(plan.refused).toHaveLength(0);
  });

  it("refuses cut_fillers when none found", () => {
    const p = makeProject({
      cues: [{ id: "c1", start: 1.0, end: 2.0, text: "Hello guys." }],
    });
    const plan = planChanges(p, [{ type: "cut_fillers" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toBe("I found no ums or uhs in the captions.");
  });

  it("cut_fillers pads a very short um so it can really be cut", () => {
    const p = makeProject({
      cues: [
        {
          id: "c1",
          start: 1.0,
          end: 3.0,
          text: "um hello um guys",
          words: [
            { text: "um", start: 1.0, end: 1.1 },
            { text: "hello", start: 1.2, end: 1.7 },
            { text: "um", start: 2.0, end: 2.4 },
            { text: "guys", start: 2.5, end: 3.0 },
          ],
        },
      ],
    });
    const plan = planChanges(p, [{ type: "cut_fillers" }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("cut_fillers");
    const ranges = (plan.changes[0] as { ranges: { from: number; to: number }[] }).ranges;
    expect(ranges).toHaveLength(2);
    expect(ranges.every((r) => r.to - r.from >= 0.1999)).toBe(true);
    expect(plan.refused).toHaveLength(0);
  });

  it("accepts tighten_pauses with a long gap", () => {
    const p = makeProject({
      cues: [
        { id: "c1", start: 1.0, end: 2.0, text: "Hello" },
        { id: "c2", start: 3.5, end: 4.5, text: "guys" },
      ],
    });
    const plan = planChanges(p, [{ type: "tighten_pauses" }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("tighten_pauses");
    expect(plan.refused).toHaveLength(0);
  });

  it("refuses tighten_pauses when none found", () => {
    const p = makeProject({
      cues: [
        { id: "c1", start: 1.0, end: 2.0, text: "Hello" },
        { id: "c2", start: 2.1, end: 3.1, text: "guys" },
      ],
    });
    const plan = planChanges(p, [{ type: "tighten_pauses" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toBe("I found no long pauses.");
  });

  it("cut_fillers + remove_piece keeps only the cut and refuses the piece change", () => {
    const p = makeProject({
      cues: [{ id: "c1", start: 1.0, end: 2.0, text: "Hello um guys." }],
    });
    const plan = planChanges(p, [
      { type: "cut_fillers" },
      { type: "remove_piece", piece: 1 },
    ]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("cut_fillers");
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toContain("Piece changes wait");
  });

  it("refuses cut_words that would cut most of the video", () => {
    const p = makeProject({
      clips: [makeClip("short", 0, 10)],
      cues: [{ id: "c1", start: 0.5, end: 9.5, text: "alpha beta gamma delta" }],
    });
    const plan = planChanges(p, [{ type: "cut_words", words: "alpha beta gamma delta" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toBe("That would cut most of the video.");
  });

  it("refuses cut_start that cuts the promise line", () => {
    const p = makeProject({
      clips: [makeClip("long", 0, 45)],
      cues: [{ id: "c1", start: 10, end: 12, text: "I got my citizenship" }],
    });
    const plan = planChanges(p, [{ type: "cut_start", seconds: 20 }], { promise: "got my citizenship" });
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toContain("line your reel is about");
  });

  it("accepts cut_start that does not cut the promise line", () => {
    const p = makeProject({
      clips: [makeClip("long", 0, 45)],
      cues: [{ id: "c1", start: 10, end: 12, text: "I got my citizenship" }],
    });
    const plan = planChanges(p, [{ type: "cut_start", seconds: 9 }], { promise: "got my citizenship" });
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("cut_start");
    expect(plan.refused).toHaveLength(0);
  });

  it("tighten_pauses leaves pauses near laughter and reports it", () => {
    const p = makeProject({
      cues: [
        { id: "c1", start: 1.0, end: 2.0, text: "Hello" },
        { id: "c2", start: 6.0, end: 7.0, text: "guys" },
        { id: "c3", start: 10.0, end: 11.0, text: "Another" },
      ],
    });
    const laughter = [{ start: 3.0, end: 4.0 }];
    const plan = planChanges(p, [{ type: "tighten_pauses" }], { laughter });
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("tighten_pauses");
    const ranges = (plan.changes[0] as { ranges: { from: number; to: number }[] }).ranges;
    expect(ranges).toHaveLength(1);
    expect(plan.changes[0].summary).toContain("left 1 where people are laughing");
    expect(plan.refused).toHaveLength(0);
  });

  it("tighten_pauses refuses when all pauses are near laughter", () => {
    const p = makeProject({
      cues: [
        { id: "c1", start: 1.0, end: 2.0, text: "Hello" },
        { id: "c2", start: 6.0, end: 7.0, text: "guys" },
        { id: "c3", start: 10.0, end: 11.0, text: "Another" },
      ],
    });
    const laughter = [{ start: 3.0, end: 8.0 }];
    const plan = planChanges(p, [{ type: "tighten_pauses" }], { laughter });
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toBe("Every long pause there has people laughing, so I left them.");
  });

  it("tighten_pauses cuts all pauses when no laughter", () => {
    const p = makeProject({
      cues: [
        { id: "c1", start: 1.0, end: 2.0, text: "Hello" },
        { id: "c2", start: 6.0, end: 7.0, text: "guys" },
        { id: "c3", start: 10.0, end: 11.0, text: "Another" },
      ],
    });
    const plan = planChanges(p, [{ type: "tighten_pauses" }], { laughter: null });
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("tighten_pauses");
    const ranges = (plan.changes[0] as { ranges: { from: number; to: number }[] }).ranges;
    expect(ranges).toHaveLength(2);
    expect(plan.changes[0].summary).not.toContain("laughing");
    expect(plan.refused).toHaveLength(0);
  });

  it("accepts cut_time with numbers", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "cut_time", from: 2.2, to: 2.8 }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("cut_words");
    expect((plan.changes[0] as { ranges: unknown[] }).ranges).toEqual([{ from: 2.2, to: 2.8 }]);
    expect(plan.changes[0].summary).toContain("Cut 0:02.20 to 0:02.80");
    expect(plan.refused).toHaveLength(0);
  });

  it("accepts cut_time with M:S.F strings", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "cut_time", from: "0:02.20", to: "0:02.80" }]);
    expect(plan.changes).toHaveLength(1);
    expect((plan.changes[0] as { ranges: unknown[] }).ranges).toEqual([{ from: 2.2, to: 2.8 }]);
    expect(plan.refused).toHaveLength(0);
  });

  it("accepts cut_time with plain-number strings", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "cut_time", from: "2.2", to: "2.8" }]);
    expect(plan.changes).toHaveLength(1);
    expect((plan.changes[0] as { ranges: unknown[] }).ranges).toEqual([{ from: 2.2, to: 2.8 }]);
    expect(plan.refused).toHaveLength(0);
  });

  it("refuses cut_time that is too short", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "cut_time", from: 2.2, to: 2.3 }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toContain("too short");
  });

  it("refuses cut_time when end is not after start", () => {
    const p = makeProject();
    const plan1 = planChanges(p, [{ type: "cut_time", from: 5, to: 5 }]);
    expect(plan1.changes).toHaveLength(0);
    expect(plan1.refused[0]).toContain("must be after");
    const plan2 = planChanges(p, [{ type: "cut_time", from: 6, to: 4 }]);
    expect(plan2.changes).toHaveLength(0);
    expect(plan2.refused[0]).toContain("must be after");
  });

  it("refuses cut_time after the end of the video", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "cut_time", from: 30, to: 31 }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toContain("after the end");
  });

  it("clamps cut_time to the end of the video", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "cut_time", from: 20, to: 40 }]);
    expect(plan.changes).toHaveLength(1);
    expect((plan.changes[0] as { ranges: unknown[] }).ranges).toEqual([{ from: 20, to: 23 }]);
  });

  it("refuses cut_time with non-time values", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "cut_time", from: "soon", to: "later" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toContain("two times");
  });

  it("cut_time + remove_piece keeps only the cut and refuses the piece change", () => {
    const p = makeProject();
    const plan = planChanges(p, [
      { type: "cut_time", from: 2.2, to: 2.8 },
      { type: "remove_piece", piece: 2 },
    ]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("cut_words");
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toContain("Piece changes wait");
  });

  it("refuses cut_words that overlaps the promise line", () => {
    const p = makeProject({
      clips: [makeClip("long", 0, 45)],
      cues: [
        { id: "c1", start: 10, end: 11, text: "but I am a" },
        { id: "c2", start: 11, end: 12.25, text: "mom to a 14 year" },
        { id: "c3", start: 12.25, end: 13, text: "old Asian boy" },
      ],
    });
    const opts = { promise: "I am a mom to a 14 year old Asian boy" };
    
    // "but I am a" overlaps the line (starts at 10, line starts at 10.5 or similar depending on promiseLine logic, but definitely overlaps > 0.05)
    const plan1 = planChanges(p, [{ type: "cut_words", words: "but I am a" }], opts);
    expect(plan1.changes).toHaveLength(0);
    expect(plan1.refused).toHaveLength(1);
    expect(plan1.refused[0]).toContain("the line your reel is about");

    // "I am a mom" overlaps the line
    const plan2 = planChanges(p, [{ type: "cut_words", words: "I am a mom" }], opts);
    expect(plan2.changes).toHaveLength(0);
    expect(plan2.refused).toHaveLength(1);
    expect(plan2.refused[0]).toContain("the line your reel is about");

    // "but" is before the line, so it should be offered
    const plan3 = planChanges(p, [{ type: "cut_words", words: "but" }], opts);
    expect(plan3.changes).toHaveLength(1);
    expect(plan3.changes[0].type).toBe("cut_words");
    expect(plan3.refused).toHaveLength(0);

    // Without a promise, "but I am a" is offered
    const plan4 = planChanges(p, [{ type: "cut_words", words: "but I am a" }], {});
    expect(plan4.changes).toHaveLength(1);
    expect(plan4.changes[0].type).toBe("cut_words");
    expect(plan4.refused).toHaveLength(0);
  });

  it("refuses cut_time that overlaps the promise line and suggests cutting after it", () => {
    const p = makeProject({
      clips: [makeClip("long", 0, 45)],
      cues: [
        { id: "c1", start: 4.6, end: 6.1, text: "I am a mom to a 14 year old Asian boy" },
      ],
    });
    const opts = { promise: "I am a mom to a 14 year old Asian boy" };
    const plan = planChanges(p, [{ type: "cut_time", from: 5.5, to: 21.1 }], opts);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toContain("said from 0:4.6 to 0:6.1");
    expect(plan.refused[0]).toContain("0:6.1 to 0:21.1");
    expect(plan.refused[0]).toContain("Change the promise card first if you want that.");
  });
});

describe("videoPrint", () => {
  it("is unchanged by updatedAt", () => {
    const p = makeProject();
    const before = videoPrint(p);
    const p2 = { ...p, updatedAt: p.updatedAt + 10000 };
    const after = videoPrint(p2);
    expect(before).toBe(after);
  });

  it("changes when a caption is edited", () => {
    const p = makeProject();
    const before = videoPrint(p);
    const p2 = {
      ...p,
      cues: p.cues.map((c) => (c.id === "c1" ? { ...c, text: "Changed" } : c)),
    };
    const after = videoPrint(p2);
    expect(before).not.toBe(after);
  });
});

describe("planChanges voice_loud", () => {
  it("plans it for clips with sound", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "voice_loud" }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("voice_loud");
    expect(plan.changes[0].summary).toBe("Louder, even sound: the Loud setting on 4 clips");
    expect(plan.refused).toHaveLength(0);
  });

  it("says 1 clip without an s", () => {
    const p = makeProject({ clips: [makeClip("a", 0, 1)] });
    const plan = planChanges(p, [{ type: "voice_loud" }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].summary).toContain("on 1 clip");
  });

  it("refuses when already loud", () => {
    const p = makeProject();
    p.clips = p.clips.map((c) => ({ ...c, audioFx: "loud" as const }));
    const plan = planChanges(p, [{ type: "voice_loud" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toEqual(["The sound is already set to Loud on every clip."]);
  });

  it("refuses when no clip has sound", () => {
    const p = makeProject();
    p.clips = p.clips.map((c) => ({ ...c, hasAudio: false }));
    const plan = planChanges(p, [{ type: "voice_loud" }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toEqual(["No clip has sound."]);
  });

  it("never plans it twice", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "voice_loud" }, { type: "voice_loud" }]);
    expect(plan.changes).toHaveLength(1);
  });
});

describe("videoPrint and the sound setting", () => {
  it("changes when a clip's sound setting changes", () => {
    const p = makeProject();
    const before = videoPrint(p);
    p.clips[0].audioFx = "loud";
    expect(videoPrint(p)).not.toBe(before);
  });

  it("treats a missing setting as none", () => {
    const p = makeProject();
    const before = videoPrint(p);
    p.clips[0].audioFx = "none";
    expect(videoPrint(p)).toBe(before);
  });
});

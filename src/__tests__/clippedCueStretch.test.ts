import { describe, expect, it } from "vitest";
import { applyReelReveal, mergeStretchedCues } from "@/lib/edit/reelStretch";
import { cuesForRange } from "@/lib/edit/reelMaker";
import { createClip, createProject, type CaptionCue, type ReelInfo } from "@/lib/models/project";

const S: CaptionCue = {
  id: "s",
  start: 0,
  end: 4,
  text: "one two three four",
  words: [
    { text: "one", start: 0, end: 1 },
    { text: "two", start: 1, end: 2 },
    { text: "three", start: 2, end: 3 },
    { text: "four", start: 3, end: 4 },
  ],
};

const carried = (shown: { start: number; end: number }, range: { start: number; end: number }) => {
  const by = shown.start - range.start;
  const cues = cuesForRange([S], shown.start, shown.end).map((c) => ({
    ...c,
    start: c.start + by,
    end: c.end + by,
    words: c.words?.map((w) => ({ ...w, start: w.start + by, end: w.end + by })),
  }));
  return mergeStretchedCues(cues, [S], range, shown).cues;
};

describe("clipped cue stretch", () => {
  it("grows a front-carried caption back to the window", () => {
    expect(carried({ start: 0, end: 2 }, { start: 0, end: 3 })).toHaveLength(1);
    expect(carried({ start: 0, end: 2 }, { start: 0, end: 3 })[0].text).toBe("one two three");
  });

  it("restores the full caption when the window covers it", () => {
    expect(carried({ start: 0, end: 2 }, { start: 0, end: 4 })[0].text).toBe("one two three four");
  });

  it("grows a tail-carried caption back to the window", () => {
    expect(carried({ start: 2, end: 4 }, { start: 1, end: 4 })[0].text).toBe("two three four");
  });

  it("grows a middle-carried caption back to the window", () => {
    expect(carried({ start: 1, end: 3 }, { start: 0, end: 4 })[0].text).toBe("one two three four");
  });

  it("keeps a middle-carried caption cut when the window still cuts it", () => {
    expect(carried({ start: 1, end: 3 }, { start: 0, end: 3 })[0].text).toBe("one two three");
  });

  it("cuts cues to the clip length in applyReelReveal", () => {
    const info: ReelInfo = { index: 1, title: "t", score: 9, start: 0, end: 2 };
    const p = createProject({ id: "reel_prj", name: "Show · Reel 1 · t", sourceProjectId: "src_prj", reel: { ...info, media: { start: 0, end: 2 } } });
    p.clips = [{ ...createClip({ assetId: "m", name: "c", duration: 2, width: 1920, height: 1080, hasAudio: true }), inPoint: 0, outPoint: 2 }];
    p.cues = [{ ...S, words: S.words?.map((w) => ({ ...w })) }];
    applyReelReveal(p, { shown: { start: 0, end: 4 }, range: { start: 0, end: 2 }, sourceCues: [S] });
    expect(p.cues).toHaveLength(1);
    expect(p.cues[0].text).toBe("one two");
  });
});

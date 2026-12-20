import { describe, expect, it } from "vitest";
import { createClip, createProject, type CaptionCue, type TextOverlay, type VideoProject } from "@/lib/models/project";
import { mapTime, rippleTimeline, sameSequence } from "@/lib/models/ripple";
import { layoutClips } from "@/lib/models/timeline";
import { cutAfter, cutBefore, duplicateClip, removeClip, reorderClip, splitClipAt } from "@/lib/models/clipOps";

const clip = (id: string, duration: number, extra: Partial<ReturnType<typeof createClip>> = {}) => ({
  ...createClip({ assetId: extra.assetId ?? "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  ...extra,
});
const cue = (id: string, start: number, end: number, words?: [string, number, number][]): CaptionCue =>
  ({ id, text: words ? words.map((w) => w[0]).join(" ") : id, start, end, ...(words ? { words: words.map(([text, s, e]) => ({ text, start: s, end: e })) } : {}) }) as CaptionCue;
const title = (start: number, end: number, keyframes: number[] = []): TextOverlay => ({
  id: "t", kind: "text", variant: "title", text: "hi", start, end, x: 0.5, y: 0.2, fontSize: 0.05, fontFamily: "inter", color: "#fff", background: null, bold: true, italic: false, align: "center", opacity: 1, rotation: 0, maxWidth: 0.8,
  ...(keyframes.length ? { track: { keyframes: keyframes.map((t) => ({ t, x: 0.5, y: 0.5 })), offset: { x: 0, y: 0 } } } : {}),
});

/** Clip A (0..10) then clip B (10..20) on another file; captions across both, one past the end. */
const project = (): VideoProject => {
  const p = createProject({ name: "t" });
  p.clips = [clip("A", 10), clip("B", 10, { assetId: "b" })];
  p.cues = [cue("c1", 1, 3), cue("c2", 4, 6, [["hello", 4, 5], ["world", 5, 6]]), cue("c3", 9, 11), cue("c4", 12, 14), cue("c5", 25, 27)];
  p.overlays = [title(2, 8, [2, 5])];
  p.voiceovers = [{ id: "v", assetId: "va", name: "vo", text: "x", start: 13, duration: 2, volume: 1 }];
  return p;
};
const after = (edit: (p: VideoProject) => void, base = project()) => {
  const next = structuredClone(base);
  edit(next);
  expect(rippleTimeline(base, next)).toBe(true);
  return next;
};
const times = (p: VideoProject) => p.cues.map((c) => [c.id, c.start, c.end]);

describe("rippleTimeline", () => {
  it("leaves everything alone when no clip moved", () => {
    const base = project();
    const next = structuredClone(base);
    next.clips[0].zoom = 2;
    expect(rippleTimeline(base, next)).toBe(false);
    expect(next.cues).toEqual(base.cues);
    expect(sameSequence(layoutClips(base.clips), layoutClips(next.clips))).toBe(true);
  });

  it("cut before: captions of the cut part go, the rest slide left, a caption on the cut is shortened to its kept words", () => {
    const p = after((p) => expect(cutBefore(p, 5)).toBe(true));
    expect(times(p)).toEqual([
      ["c2", 0, 1],
      ["c3", 4, 6],
      ["c4", 7, 9],
      ["c5", 20, 22],
    ]);
    const c2 = p.cues[0];
    expect(c2.words).toEqual([{ text: "world", start: 0, end: 1 }]);
    expect(c2.text).toBe("world");
    expect(p.voiceovers[0].start).toBe(8);
    // The title started on the cut part: it now begins at the new start and its keyframes came along.
    expect([p.overlays[0].start, p.overlays[0].end]).toEqual([0, 3]);
    expect(p.overlays[0].track?.keyframes.map((k) => k.t)).toEqual([0, 0]);
  });

  it("cut after: a caption across the cut is clipped to it, the next clip's captions slide up", () => {
    const p = after((p) => expect(cutAfter(p, 5)).toBe(true));
    expect(times(p)).toEqual([
      ["c1", 1, 3],
      ["c2", 4, 5],
      ["c3", 5, 6],
      ["c4", 7, 9],
      ["c5", 20, 22],
    ]);
  });

  it("removing a clip drops its captions and pulls the rest up; a caption across the join keeps to the surviving clip", () => {
    const p = after((p) => void removeClip(p, "A"));
    expect(times(p)).toEqual([
      ["c3", 0, 1],
      ["c4", 2, 4],
      ["c5", 15, 17],
    ]);
    expect(p.voiceovers[0].start).toBe(3);
    // A title entirely on the removed clip is kept where it was rather than deleted.
    expect([p.overlays[0].start, p.overlays[0].end]).toEqual([2, 8]);
  });

  it("reordering carries each caption with its clip; one across the old join keeps to the clip it starts on", () => {
    const p = after((p) => expect(reorderClip(p, "B", 0)).toBe(true));
    expect(times(p)).toEqual([
      ["c4", 2, 4],
      ["c1", 11, 13],
      ["c2", 14, 16],
      ["c3", 19, 20],
      ["c5", 25, 27],
    ]);
  });

  it("splitting moves nothing", () => {
    const base = project();
    const p = after((p) => expect(splitClipAt(p, 5)).not.toBeNull(), base);
    expect(times(p)).toEqual(times(base));
    expect(p.overlays).toEqual(base.overlays);
  });

  it("duplicating a clip keeps the captions with the original and slides the later ones", () => {
    const p = after((p) => expect(duplicateClip(p, "A")).not.toBeNull());
    expect(times(p)).toEqual([
      ["c1", 1, 3],
      ["c2", 4, 6],
      ["c3", 9, 10],
      ["c4", 22, 24],
      ["c5", 35, 37],
    ]);
  });

  it("a speed change rescales the captions inside the clip, words included", () => {
    const p = after((p) => void (p.clips[0].speed = 2));
    expect(times(p)).toEqual([
      ["c1", 0.5, 1.5],
      ["c2", 2, 3],
      ["c3", 4.5, 6],
      ["c4", 7, 9],
      ["c5", 20, 22],
    ]);
    expect(p.cues[1].words?.map((w) => [w.start, w.end])).toEqual([
      [2, 2.5],
      [2.5, 3],
    ]);
  });

  it("a transition overlap slides the next clip's captions in", () => {
    const p = after((p) => void (p.clips[0].transition = { type: "fade", duration: 1 }));
    expect(times(p).find(([id]) => id === "c4")).toEqual(["c4", 11, 13]);
  });

  it("dragging a reel's edge past its media (negative in point) moves the captions right", () => {
    const base = createProject({ name: "r" });
    base.clips = [clip("R", 40, { inPoint: 2, outPoint: 30 })];
    base.cues = [cue("c", 0, 2)];
    const next = structuredClone(base);
    next.clips[0].inPoint = -1;
    expect(rippleTimeline(base, next)).toBe(true);
    expect(times(next)).toEqual([["c", 3, 5]]);
  });

  it("maps a span end that sits on a clip boundary to the clip before it", () => {
    const base = project();
    const next = structuredClone(base);
    reorderClip(next, "B", 0);
    const from = layoutClips(base.clips);
    const to = layoutClips(next.clips);
    expect(mapTime(from, to, 10, "end")?.time).toBe(20);
    expect(mapTime(from, to, 10, "start")?.time).toBe(0);
  });

  it("removes a caption whose words are all cut but whose time survives", () => {
    const base = createProject({ name: "t" });
    base.clips = [clip("A", 10), clip("B", 10, { assetId: "b" })];
    // c1 words are in 1..3 (cut part), but end is 8 (surviving part).
    base.cues = [cue("c1", 1, 8, [["a", 1, 2], ["b", 2, 3]]), cue("c2", 9, 11, [["c", 9, 10], ["d", 10, 11]])];
    const p = after((p) => expect(cutBefore(p, 5)).toBe(true), base);
    expect(times(p)).toEqual([["c2", 4, 6]]);
  });

  it("keeps only surviving words in a caption's text when some are cut", () => {
    const base = createProject({ name: "t" });
    base.clips = [clip("A", 10), clip("B", 10, { assetId: "b" })];
    // c3 words are in 3..4 (cut part) and 6..7 (surviving part), end is 8.
    base.cues = [cue("c3", 3, 8, [["a", 3, 4], ["b", 6, 7]])];
    const p = after((p) => expect(cutBefore(p, 5)).toBe(true), base);
    expect(p.cues[0].text).toBe("b");
    expect(p.cues[0].words?.map((w) => w.text)).toEqual(["b"]);
  });

  it("keeps a caption with no words when cut", () => {
    const base = createProject({ name: "t" });
    base.clips = [clip("A", 10), clip("B", 10, { assetId: "b" })];
    base.cues = [cue("c4", 1, 8)];
    const p = after((p) => expect(cutBefore(p, 5)).toBe(true), base);
    expect(times(p)).toEqual([["c4", 0, 3]]);
  });

  it("keeps a caption whose words do not overlap its span", () => {
    const base = createProject({ name: "t" });
    base.clips = [clip("A", 10), clip("B", 10, { assetId: "b" })];
    // c5 span is 6..8, words are at 1..2 (no overlap)
    base.cues = [cue("c5", 6, 8, [["a", 1, 2]])];
    const p = after((p) => expect(cutBefore(p, 5)).toBe(true), base);
    expect(times(p)).toEqual([["c5", 1, 3]]);
  });
});

describe("rippleTimeline across a fade", () => {
  const fadeBase = (cues: CaptionCue[]) => {
    const p = createProject({ name: "t" });
    p.clips = [clip("A", 10, { transition: { type: "fade", duration: 0.5 } }), clip("B", 3, { assetId: "b" })];
    p.cues = cues;
    return p;
  };
  const withoutB = (cues: CaptionCue[]) => after((p) => void removeClip(p, "B"), fadeBase(cues));

  it("keeps the outgoing clip's captions and words through a fade", () => {
    const p = withoutB([
      cue("c1", 8.5, 9.7, [["saved", 8.5, 9], ["my", 9, 9.7]]),
      cue("c2", 9.7, 10.03),
      cue("c3", 9.6, 11),
      cue("c4", 8, 11, [["one", 8, 9], ["two", 9.6, 9.8], ["three", 10.5, 11]]),
      cue("c5", 10.5, 11),
      cue("c6", 9.6, 9.9),
    ]);
    expect(times(p)).toEqual([
      ["c4", 8, 10],
      ["c1", 8.5, 9.7],
      ["c6", 9.6, 9.9],
      ["c2", 9.7, 10],
    ]);
    expect(p.cues[0].words).toEqual([
      { text: "one", start: 8, end: 9 },
      { text: "two", start: 9.6, end: 9.8 },
    ]);
    expect(p.cues[0].text).toBe("one two");
    expect(p.cues[1].words).toEqual([
      { text: "saved", start: 8.5, end: 9 },
      { text: "my", start: 9, end: 9.7 },
    ]);
    expect(p.cues[1].text).toBe("saved my");
  });

  it("drops a caption on the incoming clip when there is no fade", () => {
    const base = createProject({ name: "t" });
    base.clips = [clip("A", 10), clip("B", 3, { assetId: "b" })];
    base.cues = [cue("c", 10.5, 11)];
    expect(times(after((p) => void removeClip(p, "B"), base))).toEqual([]);
  });

  it("maps a caption in the fade to the outgoing clip when the other clip is removed", () => {
    const p = after((p) => void removeClip(p, "A"), fadeBase([cue("c", 9.6, 9.9)]));
    expect(times(p)).toEqual([["c", 0.1, 0.4]]);
  });

  it("keeps a caption that starts in one fade and ends in the next when the next clip is removed", () => {
    const base = createProject({ name: "t" });
    base.clips = [
      clip("X", 4, { transition: { type: "fade", duration: 0.5 } }),
      clip("A", 2, { transition: { type: "fade", duration: 0.5 } }),
      clip("B", 3, { assetId: "b" }),
    ];
    base.cues = [cue("c", 3.7, 5.2)];
    expect(times(after((p) => void removeClip(p, "B"), base))).toEqual([["c", 3.7, 5.2]]);
  });

  it("drops a caption that started before a fade when its outgoing clip is removed", () => {
    const base = createProject({ name: "t" });
    base.clips = [
      clip("0", 30.13),
      clip("8", 3.06, { assetId: "a8", transition: { type: "fade", duration: 0.5 } }),
      clip("9", 1.59, { assetId: "a9", transition: { type: "fade", duration: 0.5 } }),
      clip("10", 1.69, { assetId: "a10" }),
    ];
    base.cues = [
      cue("three cats.", 32.63, 33.05, [["three", 32.63, 32.99], ["cats.", 32.99, 33.05]]),
      cue("I'm", 33.05, 33.55),
      cue("a big fan.", 33.55, 34.05, [["a", 33.55, 33.69], ["big", 33.69, 33.99], ["fan.", 33.99, 34.05]]),
      cue("It's like saved my", 34.05, 35.17),
      cue("life.", 35.17, 35.47),
    ];
    const p = after((p) => void removeClip(p, "9"), base);
    expect(times(p)).toEqual([
      ["three cats.", 32.63, 33.05],
      ["It's like saved my", 32.96, 34.08],
      ["life.", 34.08, 34.38],
    ]);
    expect(p.cues[0].words).toEqual([
      { text: "three", start: 32.63, end: 32.99 },
      { text: "cats.", start: 32.99, end: 33.05 },
    ]);
    expect(p.cues[0].text).toBe("three cats.");
  });

  it("keeps a caption that starts inside the fade into a kept clip", () => {
    const p = after((p) => void removeClip(p, "A"), fadeBase([cue("c", 9.6, 10.6, [["in", 9.6, 9.9], ["out", 9.9, 10.6]])]));
    expect(times(p)).toEqual([["c", 0.1, 1.1]]);
    expect(p.cues[0].words).toEqual([
      { text: "in", start: 0.1, end: 0.4 },
      { text: "out", start: 0.4, end: 1.1 },
    ]);
  });

  it("leaves a caption that starts before a fade on a kept outgoing clip alone when a later clip is removed", () => {
    const base = createProject({ name: "t" });
    base.clips = [
      clip("A", 10, { transition: { type: "fade", duration: 0.5 } }),
      clip("B", 5, { assetId: "b", transition: { type: "fade", duration: 0.5 } }),
      clip("C", 3, { assetId: "c" }),
    ];
    base.cues = [cue("c", 9.2, 10.2, [["one", 9.2, 9.7], ["two", 9.7, 10.2]])];
    const p = after((p) => void removeClip(p, "C"), base);
    expect(times(p)).toEqual([["c", 9.2, 10.2]]);
    expect(p.cues[0].words).toEqual([
      { text: "one", start: 9.2, end: 9.7 },
      { text: "two", start: 9.7, end: 10.2 },
    ]);
  });
});

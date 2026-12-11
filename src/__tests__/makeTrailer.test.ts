import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeTrailer } from "@/lib/recap/makeTrailer";
import { createProject, createClip, type VideoProject, type Clip } from "@/lib/models/project";

vi.mock("@/lib/recap/cutPieces", () => ({
  cutEach: vi.fn(async (_blob: Blob, pieces: { start: number; seconds: number }[]) =>
    pieces.map(() => new Blob(["mock"], { type: "video/mp4" })),
  ),
}));

vi.mock("@/lib/storage/db", () => ({
  getAsset: vi.fn(async () => ({ blob: new Blob(["src"], { type: "video/mp4" }) })),
  saveProject: vi.fn(async () => undefined),
  deleteProject: vi.fn(async () => undefined),
}));

let clipCounter = 0;
vi.mock("@/lib/media/import", () => ({
  importVideo: vi.fn(async (file: File) => {
    const opening = file.name === "opener.mp4";
    clipCounter++;
    return {
      clip: {
        id: opening ? "opener-clip" : `clip-${clipCounter}`,
        assetId: opening ? "opener-asset" : `asset-${clipCounter}`,
        inPoint: 0,
        outPoint: opening ? 3.5 : 100,
        duration: opening ? 3.5 : 100,
        width: 1920,
        height: 1080,
        look: undefined,
        background: undefined,
      } as unknown as Clip,
      blob: new Blob(["imported"], { type: "video/mp4" }),
    };
  }),
  updateProjectThumbnail: vi.fn(async () => undefined),
}));

vi.mock("@/lib/tracking/autoReframe", () => ({
  autoReframe: vi.fn(async () => []),
}));

vi.mock("@/lib/coach/titlePlace", () => ({
  clearOverlayY: vi.fn(async () => null),
}));

vi.mock("@/lib/ffmpegEngine", () => ({
  ffmpegEngine: {},
  FFmpegHungError: class extends Error {},
}));

import { cutEach } from "@/lib/recap/cutPieces";
import { importVideo } from "@/lib/media/import";
import { deleteProject } from "@/lib/storage/db";

function makeSource(): VideoProject {
  const p = createProject({ name: "Test", formatId: "16x9" });
  const clip = createClip({ name: "test", assetId: "asset-1", duration: 600, width: 1920, height: 1080, hasAudio: true });
  p.clips = [clip];
  p.cues = [
    { id: "c1", start: 95, end: 99, text: "before", words: [{ start: 95, end: 96, text: "before" }] },
    { id: "c2", start: 195, end: 199, text: "second", words: [{ start: 195, end: 196, text: "second" }] },
  ];
  return p;
}

describe("makeTrailer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects when no laughs", async () => {
    const source = makeSource();
    await expect(makeTrailer({ source, laughs: [] })).rejects.toThrow("Keep at least one moment first.");
  });

  it("cuts two pieces and builds two clips", async () => {
    const source = makeSource();
    const result = await makeTrailer({
      source,
      laughs: [],
      ranges: [
        { start: 100, end: 102 },
        { start: 200, end: 202 },
      ],
    });

    expect(cutEach).toHaveBeenCalledTimes(1);
    const pieces = (cutEach as ReturnType<typeof vi.fn>).mock.calls[0][1] as { start: number; seconds: number }[];
    expect(pieces.length).toBe(2);

    // Each piece starts 8s before the range's source start and is 16s longer
    // Range 1: source start 100, so mediaStart = 92, seconds = 2 + 16 = 18
    // Range 2: source start 200, so mediaStart = 192, seconds = 2 + 16 = 18
    expect(pieces[0].start).toBeCloseTo(92, 1);
    expect(pieces[0].seconds).toBeCloseTo(18, 1);
    expect(pieces[1].start).toBeCloseTo(192, 1);
    expect(pieces[1].seconds).toBeCloseTo(18, 1);

    expect(result.clips.length).toBe(2);
    const [c1, c2] = result.clips;
    // Each clip's inPoint should be 8 (shownIn = sourceStart - mediaStart = 8)
    expect(c1.inPoint).toBeCloseTo(8, 1);
    expect(c2.inPoint).toBeCloseTo(8, 1);
  });

  it("shifts cues into the correct clip", async () => {
    const source = makeSource();
    const laughs = [
      { start: 100, end: 102 },
      { start: 200, end: 202 },
    ];
    const result = await makeTrailer({ source, laughs });

    // The cue at 195 should be in the second clip's range
    // Second clip's place = first clip's shown length (outPoint - inPoint)
    const firstClip = result.clips[0];
    const firstShownLen = firstClip.outPoint - firstClip.inPoint;

    const cueInSecond = result.cues.find((c) => c.text === "second");
    expect(cueInSecond).toBeDefined();
    // The second clip's cues start at the first clip's shown length
    expect(cueInSecond!.start).toBeCloseTo(firstShownLen, 1);
  });

  it("deletes the project if importVideo rejects", async () => {
    const source = makeSource();
    const laughs = [{ start: 100, end: 102 }];
    (importVideo as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("Import failed"));

    await expect(makeTrailer({ source, laughs })).rejects.toThrow("Import failed");
    expect(deleteProject).toHaveBeenCalled();
  });

  it("adds name tags and closing overlay, and one-word cues", async () => {
    const source = makeSource();
    const laughs = [
      { start: 100, end: 102 },
      { start: 200, end: 202 },
    ];
    const result = await makeTrailer({
      source,
      laughs,
      nameAt: (t) => (t < 150 ? "A" : "B"),
      closing: "Follow us",
    });

    expect(result.overlays.length).toBeGreaterThanOrEqual(3);
    const o0 = result.overlays[0];
    const o1 = result.overlays[1];
    const oLast = result.overlays[result.overlays.length - 1];
    expect("text" in o0 ? o0.text : "").toBe("A");
    expect("text" in o1 ? o1.text : "").toBe("B");
    expect("text" in oLast ? oLast.text : "").toBe("Follow us");

    for (const cue of result.cues) {
      const words = cue.words?.length ? cue.words : cue.text.split(/\s+/).filter(Boolean);
      expect(words.length).toBeLessThanOrEqual(1);
    }
  });

  it("puts the opening shot first and shifts cues and overlays by its length", async () => {
    const source = makeSource();
    const laughs = [
      { start: 100, end: 102 },
      { start: 200, end: 202 },
    ];
    const result = await makeTrailer({
      source,
      laughs,
      opener: new Blob(["opener"], { type: "video/mp4" }),
      nameAt: (t) => (t < 150 ? "A" : "B"),
      closing: "x",
    });

    expect(result.clips.length).toBe(3);
    const openerClip = result.clips[0];
    expect(openerClip.id).toBe("opener-clip");
    const shift = openerClip.outPoint - openerClip.inPoint;
    expect(shift).toBeCloseTo(3.5, 2);

    const firstCut = result.clips[1];

    const before = result.cues.find((c) => c.text === "before");
    const second = result.cues.find((c) => c.text === "second");
    expect(before).toBeDefined();
    expect(second).toBeDefined();
    // Cues are shifted by place, which starts at openerLength for first clip
    expect(before!.start).toBeCloseTo(shift, 1);
    // Second clip's cues start at openerLength + first clip's shown length
    const firstShownLen = firstCut.outPoint - firstCut.inPoint;
    expect(second!.start).toBeCloseTo(shift + firstShownLen, 1);

    const nameA = result.overlays.find((o) => o.kind === "text" && o.text === "A");
    const closing = result.overlays.find((o) => o.kind === "text" && o.text === "x");
    expect(nameA).toBeDefined();
    expect(closing).toBeDefined();
    expect(nameA!.start).toBeCloseTo(shift, 1);
    expect(closing!.start).toBeCloseTo(shift + firstShownLen, 1);
  });

  it("shows only the first part of the opening shot when openerSeconds is shorter", async () => {
    const source = makeSource();
    const laughs = [{ start: 100, end: 102 }];
    const result = await makeTrailer({
      source,
      laughs,
      opener: new Blob(["opener"], { type: "video/mp4" }),
      openerSeconds: 1.5,
      nameAt: () => "A",
      closing: "x",
    });

    expect(result.clips.length).toBe(2);
    const openerClip = result.clips[0];
    expect(openerClip.id).toBe("opener-clip");
    expect(openerClip.outPoint - openerClip.inPoint).toBeCloseTo(1.5, 2);

    const before = result.cues.find((c) => c.text === "before");
    expect(before!.start).toBeCloseTo(1.5, 1);
    const nameA = result.overlays.find((o) => o.kind === "text" && o.text === "A");
    const closing = result.overlays.find((o) => o.kind === "text" && o.text === "x");
    expect(nameA!.start).toBeCloseTo(1.5, 1);
    expect(closing!.start).toBeCloseTo(1.5, 1);
  });

  it("leaves the opening shot out when openerSeconds is 0", async () => {
    const source = makeSource();
    const laughs = [{ start: 100, end: 102 }];
    const result = await makeTrailer({
      source,
      laughs,
      opener: new Blob(["opener"], { type: "video/mp4" }),
      openerSeconds: 0,
      nameAt: () => "A",
      closing: "x",
    });

    expect(result.clips.length).toBe(1);
    expect(result.clips[0].id).not.toBe("opener-clip");
    const calls = (importVideo as ReturnType<typeof vi.fn>).mock.calls;
    expect(calls.some((call) => (call[0] as File).name === "opener.mp4")).toBe(false);
    expect(result.cues.find((c) => c.text === "before")!.start).toBeCloseTo(0, 1);
    expect(result.overlays.find((o) => o.kind === "text" && o.text === "A")!.start).toBeCloseTo(0, 1);
  });

  it("puts hook words near the top for the first three seconds", async () => {
    const source = makeSource();
    const laughs = [
      { start: 100, end: 102 },
      { start: 200, end: 202 },
    ];
    const result = await makeTrailer({
      source,
      laughs,
      hookWords: "Wait for it",
      nameAt: (t) => (t < 150 ? "A" : "B"),
      closing: "Follow us",
    });

    const hook = result.overlays.find((o) => o.kind === "text" && o.text === "Wait for it");
    expect(hook).toBeDefined();
    expect(hook!.start).toBe(0);
    expect(hook!.end).toBe(3);
    expect(hook!.y).toBeLessThan(0.5);
    // The name tags and closing line keep their own places.
    const nameA = result.overlays.find((o) => o.kind === "text" && o.text === "A");
    const closing = result.overlays.find((o) => o.kind === "text" && o.text === "Follow us");
    expect(nameA!.y).not.toBe(hook!.y);
    expect(closing!.y).not.toBe(hook!.y);
  });

  it("ends hook words at the trailer's end when it is shorter than three seconds", async () => {
    const source = makeSource();
    const result = await makeTrailer({
      source,
      laughs: [{ start: 100, end: 101 }],
      ranges: [{ start: 100, end: 101 }],
      hookWords: "Short one",
    });
    const hook = result.overlays.find((o) => o.kind === "text" && o.text === "Short one");
    expect(hook!.end).toBeCloseTo(1, 2);
  });

  it("builds clips, cues and name tags in the given order when ranges are not in time order", async () => {
    const source = makeSource();
    const result = await makeTrailer({
      source,
      laughs: [],
      ranges: [
        { start: 195, end: 202 },
        { start: 95, end: 102 },
      ],
      nameAt: (t) => (t < 150 ? "A" : "B"),
      closing: "Follow us",
    });

    expect(result.clips.length).toBe(2);
    // Both clips are 7 s long (8 s before the range is cut away).
    expect(result.clips[0].outPoint - result.clips[0].inPoint).toBeCloseTo(7, 1);
    expect(result.clips[1].outPoint - result.clips[1].inPoint).toBeCloseTo(7, 1);

    const pieces = (cutEach as ReturnType<typeof vi.fn>).mock.calls[0][1] as { start: number; seconds: number }[];
    expect(pieces[0].start).toBeCloseTo(187, 1);
    expect(pieces[1].start).toBeCloseTo(87, 1);

    // The later moment plays first, so the cues follow that order.
    expect(result.cues.find((c) => c.text === "second")!.start).toBeCloseTo(0, 1);
    expect(result.cues.find((c) => c.text === "before")!.start).toBeCloseTo(7, 1);

    const texts = result.overlays.filter((o) => o.kind === "text").map((o) => o.text);
    expect(texts).toEqual(["B", "A", "Follow us"]);
    expect(result.overlays.find((o) => o.kind === "text" && o.text === "B")!.start).toBeCloseTo(0, 1);
    expect(result.overlays.find((o) => o.kind === "text" && o.text === "A")!.start).toBeCloseTo(7, 1);
  });

  it("uses provided ranges when given", async () => {
    const source = makeSource();
    const result = await makeTrailer({
      source,
      laughs: [],
      ranges: [{ start: 50, end: 52 }],
    });

    expect(cutEach).toHaveBeenCalledTimes(1);
    const pieces = (cutEach as ReturnType<typeof vi.fn>).mock.calls[0][1] as { start: number; seconds: number }[];
    expect(pieces.length).toBe(1);
    // mediaStart = max(0, 50 - 8) = 42, seconds = 2 + 16 = 18
    expect(pieces[0].start).toBeCloseTo(42, 1);
    expect(pieces[0].seconds).toBeCloseTo(18, 1);
    expect(result.clips.length).toBe(1);
  });
});

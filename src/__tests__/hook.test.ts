import { describe, expect, it } from "vitest";
import {
  openingId,
  startOnWords,
  trailerOrder,
  hookAsk,
  type HookLaugh,
} from "@/lib/recap/hook";
import { measureHook, type HookInput } from "@/lib/coach/hookMeasures";
import { hookVerdict } from "@/lib/coach/hookVerdict";
import { hookCheckDetails } from "@/lib/coach/hookDetail";
import { type MomentEdit } from "@/lib/recap/momentEdits";
import type { Cue } from "@/lib/recap/trailerRanges";
import { fixKindFor } from "@/lib/coach/fixPlans";

describe("openingId", () => {
  const laughs: HookLaugh[] = [
    { id: "a", start: 10, end: 12 },
    { id: "b", start: 20, end: 22 },
    { id: "c", start: 30, end: 32 },
  ];

  it("returns chosen if it is in kept", () => {
    expect(openingId(laughs, ["a", "b", "c"], "b")).toBe("b");
  });

  it("falls back to first kept laugh if chosen is not kept", () => {
    expect(openingId(laughs, ["b", "c"], "a")).toBe("b");
  });

  it("returns null if no kept laughs", () => {
    expect(openingId(laughs, [], "a")).toBeNull();
    expect(openingId(laughs, [], null)).toBeNull();
  });

  it("returns first kept laugh if chosen is null", () => {
    expect(openingId(laughs, ["c", "b"], null)).toBe("b");
  });
});

describe("startOnWords", () => {
  it("trims silence when speech starts later", () => {
    const range = { start: 10, end: 20 };
    const cues: Cue[] = [{ start: 11, end: 12, text: "hello" }];
    const result = startOnWords(range, cues);
    expect(result.start).toBeCloseTo(10.9);
    expect(result.end).toBeCloseTo(20);
  });

  it("keeps range when speech starts at once", () => {
    const range = { start: 10, end: 20 };
    const cues: Cue[] = [{ start: 10, end: 12, text: "hello" }];
    const result = startOnWords(range, cues);
    expect(result.start).toBeCloseTo(10);
    expect(result.end).toBeCloseTo(20);
  });

  it("keeps range when trimming leaves less than 1 second", () => {
    const range = { start: 10, end: 10.5 };
    const cues: Cue[] = [{ start: 10.2, end: 10.4, text: "hi" }];
    const result = startOnWords(range, cues);
    expect(result.start).toBeCloseTo(10);
    expect(result.end).toBeCloseTo(10.5);
  });

  it("keeps range when no cues", () => {
    const range = { start: 10, end: 20 };
    const result = startOnWords(range, []);
    expect(result.start).toBeCloseTo(10);
    expect(result.end).toBeCloseTo(20);
  });
});

describe("trailerOrder", () => {
  const laughs: HookLaugh[] = [
    { id: "a", start: 10, end: 12 },
    { id: "b", start: 30, end: 32 },
  ];
  const cues: Cue[] = [];
  const duration = 100;

  it("puts the opening moment first and keeps the rest in time order", () => {
    const edits: Record<string, MomentEdit> = {
      a: { pieces: [{ start: 10, end: 12 }] },
      b: { pieces: [{ start: 30, end: 32 }] },
    };
    const result = trailerOrder(laughs, ["a", "b"], edits, cues, duration, null);
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ start: 10, end: 12 });
    expect(result[1]).toEqual({ start: 30, end: 32 });
  });

  it("does not duplicate when another moment overlaps the opening", () => {
    const edits: Record<string, MomentEdit> = {
      a: { pieces: [{ start: 10, end: 12 }] },
      b: { pieces: [{ start: 11, end: 13 }] },
    };
    const result = trailerOrder(laughs, ["a", "b"], edits, cues, duration, null);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ start: 10, end: 13 });
  });

  it("does not trim an edited opening moment", () => {
    const edits: Record<string, MomentEdit> = {
      a: { pieces: [{ start: 10, end: 12 }] },
      b: { pieces: [{ start: 30, end: 32 }] },
    };
    const cuesWithSilence: Cue[] = [{ start: 11, end: 12, text: "hi" }];
    const result = trailerOrder(laughs, ["a", "b"], edits, cuesWithSilence, duration, null);
    expect(result[0]).toEqual({ start: 10, end: 12 });
  });

  it("trims silence for unedited opening moment", () => {
    const edits: Record<string, MomentEdit> = {};
    const cuesWithSilence: Cue[] = [{ start: 11, end: 12, text: "hi" }];
    // defaultEdit for a (10-12) with cuesWithSilence:
    // pieceFor: end = min(100, min(12, 10+2.5)+0.4) = 12.4
    // earliest = 12.4 - 7 = 5.4
    // before = [] -> start = 10 - 4 = 6
    // start = max(6, 5.4) = 6
    // start = min(6, 12.4-3) = 6
    // start = max(0, 6) = 6
    // end = min(100, max(12.4, 6+3)) = 12.4
    // So default piece is { start: 6, end: 12.4 }
    // startOnWords({ start: 6, end: 12.4 }, [{ start: 11, end: 12 }])
    // cue.start (11) > range.start (6) + 0.1 -> true
    // newStart = 11 - 0.1 = 10.9
    // range.end (12.4) - newStart (10.9) = 1.5 >= 1 -> true
    // result: { start: 10.9, end: 12.4 }
    const result = trailerOrder(laughs, ["a", "b"], edits, cuesWithSilence, duration, null);
    expect(result[0].start).toBeCloseTo(10.9);
    expect(result[0].end).toBeCloseTo(12.4);
  });
});

describe("hookAsk", () => {
  const laughs: HookLaugh[] = [
    { id: "a", start: 10, end: 12 },
    { id: "b", start: 20, end: 22 },
    { id: "c", start: 30, end: 32 },
  ];

  it("skips empty text", () => {
    const result = hookAsk(laughs, ["a", "b", "c"], (l) => (l.id === "b" ? "" : "text"));
    expect(result.ids).toEqual(["a", "c"]);
    expect(result.moments).toHaveLength(2);
  });

  it("caps at 12", () => {
    const manyLaughs: HookLaugh[] = Array.from({ length: 15 }, (_, i) => ({
      id: `id-${i}`,
      start: i * 10,
      end: i * 10 + 2,
    }));
    const result = hookAsk(manyLaughs, manyLaughs.map(l => l.id), () => "text");
    expect(result.ids).toHaveLength(12);
    expect(result.moments).toHaveLength(12);
  });

  it("calculates seconds correctly", () => {
    const result = hookAsk(laughs, ["a"], () => "text");
    expect(result.moments[0].seconds).toBe(2);
  });

  it("ensures minimum 1 second", () => {
    const shortLaugh: HookLaugh[] = [{ id: "s", start: 10, end: 10.4 }];
    const result = hookAsk(shortLaugh, ["s"], () => "text");
    expect(result.moments[0].seconds).toBe(1);
  });
});

function baseHookInput(cues: HookInput["cues"]): HookInput {
  return {
    duration: 60,
    pieces: [{ start: 0, end: 60, still: false }],
    texts: [{ start: 0, end: 2, text: "Hello there" }],
    cues,
    loudness: [1, 1, 1, 1],
    step: 1,
    laughs: [],
    faces: [{ time: 0.5, face: "close" }],
  };
}

describe("sentence start hook check", () => {
  it("midSentence adds a bad line and a sentence detail", () => {
    const input = baseHookInput([
      { start: 0, end: 2, text: "then I saw it" },
      { start: 3, end: 5, text: "The end" },
    ]);
    const m = measureHook(input);
    const v = hookVerdict(m);
    expect(v.bad.some((l) => l.includes("mid-sentence"))).toBe(true);
    const details = hookCheckDetails(m);
    const sentence = details.find((d) => d.id === "sentence");
    expect(sentence).toBeDefined();
    expect(sentence!.status).toBe("bad");
  });

  it("ok adds a good line", () => {
    const input = baseHookInput([
      { start: 0, end: 2, text: "I went to the store" },
    ]);
    const m = measureHook(input);
    const v = hookVerdict(m);
    expect(v.good.some((l) => l.includes("whole sentence"))).toBe(true);
  });

  it("no captions adds neither", () => {
    const input = baseHookInput([]);
    const m = measureHook(input);
    const v = hookVerdict(m);
    expect(v.good.some((l) => l.includes("whole sentence"))).toBe(false);
    expect(v.bad.some((l) => l.includes("mid-sentence"))).toBe(false);
    const details = hookCheckDetails(m);
    expect(details.find((d) => d.id === "sentence")).toBeUndefined();
  });

  it("TikTok adds neither", () => {
    const input = baseHookInput([
      { start: 0, end: 2, text: "and then I saw it" },
      { start: 3, end: 5, text: "The end" },
    ]);
    const m = { ...measureHook(input), tiktok: true };
    const v = hookVerdict(m);
    expect(v.good.some((l) => l.includes("whole sentence"))).toBe(false);
    expect(v.bad.some((l) => l.includes("mid-sentence"))).toBe(false);
    const details = hookCheckDetails(m);
    expect(details.find((d) => d.id === "sentence")).toBeUndefined();
  });
});

describe("title at start hook check", () => {
  const cues: Cue[] = [];

  it("title up from start is good", () => {
    const input = { ...baseHookInput(cues), texts: [{ start: 0, end: 5, text: "Hi" }] };
    const m = measureHook(input);
    const v = hookVerdict(m);
    expect(v.good.some((l) => l.includes("A title is up from the start"))).toBe(true);
    const details = hookCheckDetails(m);
    const title = details.find((d) => d.id === "title");
    expect(title).toBeDefined();
    expect(title!.status).toBe("good");
  });

  it("no title is bad", () => {
    const input = { ...baseHookInput(cues), texts: [] };
    const m = measureHook(input);
    const v = hookVerdict(m);
    expect(v.bad.some((l) => l.includes("No title on screen at the start"))).toBe(true);
    const details = hookCheckDetails(m);
    const title = details.find((d) => d.id === "title");
    expect(title).toBeDefined();
    expect(title!.status).toBe("bad");
  });

  it("title gone early is bad", () => {
    const input = { ...baseHookInput(cues), texts: [{ start: 0, end: 1.5, text: "Hi" }] };
    const m = measureHook(input);
    const v = hookVerdict(m);
    expect(v.bad.some((l) => l.includes("title is gone"))).toBe(true);
  });

  it("TikTok skips title check", () => {
    const input = { ...baseHookInput(cues), texts: [] };
    const m = { ...measureHook(input), tiktok: true };
    const v = hookVerdict(m);
    expect(v.bad.some((l) => l.includes("No title on screen at the start"))).toBe(false);
    const details = hookCheckDetails(m);
    expect(details.find((d) => d.id === "title")).toBeUndefined();
  });

  it("fixKindFor title is title", () => {
    expect(fixKindFor("title")).toBe("title");
  });
});

describe("title cover hook check", () => {
  const cues: Cue[] = [];

  it("clear is good", () => {
    const input = baseHookInput(cues);
    const m = { ...measureHook(input), titleCover: { kind: "clear" as const, at: 0.5, share: 0.4, faces: [] } };
    const v = hookVerdict(m);
    expect(v.good.some((l) => l.includes("The title does not cover your face"))).toBe(true);
    const details = hookCheckDetails(m);
    const cover = details.find((d) => d.id === "cover");
    expect(cover).toBeDefined();
    expect(cover!.status).toBe("good");
  });

  it("covered is bad", () => {
    const input = baseHookInput(cues);
    const m = { ...measureHook(input), titleCover: { kind: "covered" as const, at: 0.5, share: 0.4, faces: [] } };
    const v = hookVerdict(m);
    expect(v.bad.some((l) => l.includes("covers your face"))).toBe(true);
    const details = hookCheckDetails(m);
    const cover = details.find((d) => d.id === "cover");
    expect(cover).toBeDefined();
    expect(cover!.status).toBe("bad");
  });

  it("noFace adds neither line nor detail", () => {
    const input = baseHookInput(cues);
    const m = { ...measureHook(input), titleCover: { kind: "noFace" as const, at: 0.5, share: 0.4, faces: [] } };
    const v = hookVerdict(m);
    expect(v.good.some((l) => l.includes("face") && l.includes("title"))).toBe(false);
    expect(v.bad.some((l) => l.includes("face") && l.includes("title"))).toBe(false);
    const details = hookCheckDetails(m);
    expect(details.find((d) => d.id === "cover")).toBeUndefined();
  });

  it("TikTok skips cover check", () => {
    const input = baseHookInput(cues);
    const m = { ...measureHook(input), tiktok: true, titleCover: { kind: "covered" as const, at: 0.5, share: 0.4, faces: [] } };
    const v = hookVerdict(m);
    expect(v.bad.some((l) => l.includes("covers your face"))).toBe(false);
    const details = hookCheckDetails(m);
    expect(details.find((d) => d.id === "cover")).toBeUndefined();
  });

  it("fixKindFor cover is titleSpot", () => {
    expect(fixKindFor("cover")).toBe("titleSpot");
  });

  it("fixKindFor claims, framing, sentence is note", () => {
    expect(fixKindFor("claims")).toBe("note");
    expect(fixKindFor("framing")).toBe("note");
    expect(fixKindFor("sentence")).toBe("note");
  });
});

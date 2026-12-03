// @vitest-environment node
import { describe, it, expect } from "vitest";
import { openingIdeas, type OpeningInput } from "@/lib/coach/openings";

function base(over: Partial<OpeningInput>): OpeningInput {
  return {
    duration: 60,
    cues: [],
    laughs: null,
    loudness: null,
    step: 1,
    ...over,
  };
}

describe("openingIdeas", () => {
  it("words idea when first cue starts after 1.5s", () => {
    const r = openingIdeas(base({ cues: [{ start: 5.5, end: 6, text: "hi" }] }));
    expect(r[0].id).toBe("words");
    expect(r[0].kind).toBe("cut");
    expect(r[0].from).toBe(0);
    expect(r[0].to).toBe(5.3);
    expect(r[0].why).toBe("Cuts the 5.3 s before anyone speaks.");
  });

  it("no words idea when first cue starts at or before 1.5s", () => {
    const r = openingIdeas(base({ cues: [{ start: 1.5, end: 2, text: "hi" }] }));
    expect(r.find((o) => o.id === "words")).toBeUndefined();
  });

  it("laugh idea picks highest (end-start)*score among start>=4", () => {
    const r = openingIdeas(base({
      laughs: [
        { start: 5, end: 6, score: 1 },
        { start: 23, end: 26, score: 2 },
      ],
    }));
    const laugh = r.find((o) => o.id === "laugh");
    expect(laugh).toBeDefined();
    expect(laugh!.kind).toBe("teaser");
    expect(laugh!.from).toBe(19.5);
    expect(laugh!.to).toBe(24.2);
    expect(laugh!.why).toBe("Plays the laugh at 0:23 first, then starts the show.");
  });

  it("laugh from snaps to nearby cue start", () => {
    const r = openingIdeas(base({
      cues: [{ start: 20, end: 21, text: "x" }],
      laughs: [{ start: 23, end: 26, score: 2 }],
    }));
    const laugh = r.find((o) => o.id === "laugh")!;
    expect(laugh.from).toBe(20);
  });

  it("loud idea when mean >= 1.2x overall", () => {
    const loudness = new Array(60).fill(1);
    for (let k = 31; k < 34; k++) loudness[k] = 10;
    const r = openingIdeas(base({ loudness, step: 1 }));
    const loud = r.find((o) => o.id === "loud");
    expect(loud).toBeDefined();
    expect(loud!.from).toBe(31);
    expect(loud!.to).toBe(34);
    expect(loud!.why).toBe("Plays 3 loud seconds from 0:31 first.");
  });

  it("loud skipped when mean below 1.2x overall", () => {
    const loudness = new Array(60).fill(1);
    for (let k = 31; k < 34; k++) loudness[k] = 1.1;
    const r = openingIdeas(base({ loudness, step: 1 }));
    expect(r.find((o) => o.id === "loud")).toBeUndefined();
  });

  it("loud skipped when within 5s of laugh from", () => {
    const loudness = new Array(60).fill(1);
    for (let k = 20; k < 23; k++) loudness[k] = 10;
    const r = openingIdeas(base({
      loudness, step: 1,
      laughs: [{ start: 23, end: 26, score: 2 }],
    }));
    expect(r.find((o) => o.id === "loud")).toBeUndefined();
  });

  it("no teasers for videos shorter than 8s", () => {
    const r = openingIdeas(base({
      duration: 5,
      cues: [{ start: 3, end: 4, text: "x" }],
      laughs: [{ start: 4, end: 5, score: 2 }],
    }));
    expect(r.every((o) => o.kind === "cut")).toBe(true);
  });
});

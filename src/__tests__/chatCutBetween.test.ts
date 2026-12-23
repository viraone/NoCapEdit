import { describe, expect, it } from "vitest";
import { createClip, createProject } from "@/lib/models/project";
import { removedWordsBetween } from "@/lib/chat/cutBetween";

function makeProject() {
  const p = createProject({ name: "t" });
  const clip = {
    ...createClip({ assetId: "a", name: "c", duration: 30, width: 1080, height: 1920, hasAudio: true }),
    id: "c",
  };
  p.clips = [clip];
  p.cues = [
    {
      id: "cue1",
      start: 6.64,
      end: 8.77,
      text: "smell bad. We have odor spreads evenly.",
      words: [
        { text: "smell", start: 6.64, end: 6.96 },
        { text: "bad.", start: 6.96, end: 7.01 },
        { text: "We", start: 7.31, end: 7.45 },
        { text: "have", start: 7.45, end: 7.53 },
        { text: "odor", start: 7.53, end: 7.57 },
        { text: "spreads", start: 7.57, end: 8.03 },
        { text: "evenly.", start: 8.03, end: 8.77 },
      ],
    },
    {
      id: "cue2",
      start: 12.23,
      end: 14.33,
      text: "currently dollars. We will now introduce",
      words: [
        { text: "currently", start: 12.23, end: 12.53 },
        { text: "dollars.", start: 12.53, end: 12.57 },
        { text: "We", start: 12.87, end: 13.03 },
        { text: "will", start: 13.03, end: 13.23 },
        { text: "now", start: 13.23, end: 13.79 },
        { text: "introduce", start: 13.79, end: 14.33 },
      ],
    },
  ];
  return p;
}

describe("removedWordsBetween", () => {
  it("returns startOn, at and endAfter for both lines", () => {
    const p = makeProject();
    const r = removedWordsBetween(p, "smell bad.", "We will now introduce");
    expect(r).toEqual({ startOn: "We have odor", at: 7.31, endAfter: "evenly. currently dollars." });
  });

  it("returns startOn and at for after only", () => {
    const p = makeProject();
    const r = removedWordsBetween(p, "smell bad.", null);
    expect(r).toEqual({ startOn: "We have odor", at: 7.31 });
  });

  it("returns endAfter for before only", () => {
    const p = makeProject();
    const r = removedWordsBetween(p, null, "We will now");
    expect(r).toEqual({ endAfter: "evenly. currently dollars." });
  });

  it("refuses when lines are already next to each other", () => {
    const p = makeProject();
    const r = removedWordsBetween(p, "dollars.", "We will now");
    expect(r).toEqual({ refused: "Those two lines are already next to each other." });
  });

  it("refuses when after phrase is not found", () => {
    const p = makeProject();
    const r = removedWordsBetween(p, "words never said", "We will now");
    expect(r).toHaveProperty("refused");
    expect((r as { refused: string }).refused).toContain("words never said");
  });

  it("clips both phrases to words F..L", () => {
    const p = makeProject();
    const r = removedWordsBetween(p, "spreads evenly.", "We will now");
    expect(r).toEqual({ startOn: "currently dollars.", at: 12.23, endAfter: "currently dollars." });
  });
});

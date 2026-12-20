import { describe, expect, it } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import { planCaptions, applyCaptions, type CaptionsChange } from "@/lib/chat/areas/captionsArea";
import { NOT_POSSIBLE } from "@/lib/chat/areas/shared";
import { countOverlaps } from "@/lib/captions/fixOverlaps";

const makeProject = () => {
  const p = createProject({ name: "t" });
  p.clips = [{ ...createClip({ assetId: "a", name: "A", duration: 20, width: 1920, height: 1080, hasAudio: true }), id: "A" }];
  return p;
};

const cue = (id: string, start: number, end: number, text: string) => ({ id, start, end, text });

const changeOf = (r: ReturnType<typeof planCaptions>): CaptionsChange => {
  if (!r || !("change" in r)) {
    throw new Error("no change planned");
  }
  return r.change;
};

describe("planCaptions", () => {
  it("returns null for an unknown type", () => {
    const p = makeProject();
    expect(planCaptions(p, { type: "nope" })).toBeNull();
  });

  it("plans caption_look", () => {
    const p = makeProject();
    const r = planCaptions(p, { type: "caption_look", look: "hormozi" });
    const c = changeOf(r);
    expect((c as { presetId: string }).presetId).toBe("hormozi");
    expect(c.summary).toBe("Caption look: hormozi");
    expect(applyCaptions(p, c)).toBe(true);
    expect(p.subtitleStyle.presetId).toBe("hormozi");
  });

  it("refuses an unknown caption look", () => {
    const p = makeProject();
    const r = planCaptions(p, { type: "caption_look", look: "nope" });
    expect(r).toEqual({ refused: "There is no caption look called that." });
  });

  it("plans caption_place by where", () => {
    const p = makeProject();
    const r = planCaptions(p, { type: "caption_place", where: "top" });
    const c = changeOf(r);
    expect((c as { y: number }).y).toBe(0.14);
    expect(applyCaptions(p, c)).toBe(true);
    expect(p.subtitleStyle.y).toBe(0.14);
  });

  it("plans caption_place by percent", () => {
    const p = makeProject();
    const r = planCaptions(p, { type: "caption_place", percent: 30 });
    const c = changeOf(r);
    expect((c as { y: number }).y).toBe(0.3);
  });

  it("refuses caption_place with nothing", () => {
    const p = makeProject();
    const r = planCaptions(p, { type: "caption_place" });
    expect(r).toEqual({ refused: NOT_POSSIBLE });
  });

  it("plans caption_color with name and hex", () => {
    const p = makeProject();
    const r = planCaptions(p, { type: "caption_color", text: "yellow", accent: "#FF0000" });
    const c = changeOf(r);
    expect(applyCaptions(p, c)).toBe(true);
    expect(p.subtitleStyle.textColor).toBe("#ffd60a");
    expect(p.subtitleStyle.accentColor).toBe("#ff0000");
  });

  it("plans caption_color default to null", () => {
    const p = makeProject();
    p.subtitleStyle.textColor = "#111111";
    p.subtitleStyle.accentColor = "#123456";
    const r = planCaptions(p, { type: "caption_color", text: "default" });
    const c = changeOf(r);
    expect(applyCaptions(p, c)).toBe(true);
    expect(p.subtitleStyle.textColor).toBeNull();
    expect(p.subtitleStyle.accentColor).toBe("#123456");
  });

  it("refuses an invalid colour", () => {
    const p = makeProject();
    const r = planCaptions(p, { type: "caption_color", text: "shiny" });
    expect(r).toEqual({ refused: "Use a colour name or a code like #ffcc00." });
  });

  it("plans caption_options", () => {
    const p = makeProject();
    const before = p.subtitleStyle.highlight;
    const r = planCaptions(p, { type: "caption_options", uppercase: true, width: "narrow" });
    const c = changeOf(r);
    expect(applyCaptions(p, c)).toBe(true);
    expect(p.subtitleStyle.uppercase).toBe(true);
    expect(p.subtitleStyle.maxWidth).toBe(0.6);
    expect(p.subtitleStyle.highlight).toBe(before);
  });

  it("plans fix_overlaps", () => {
    const p = makeProject();
    p.cues = [cue("1", 0, 2, "a"), cue("2", 1.5, 3, "b")];
    const r = planCaptions(p, { type: "fix_overlaps" });
    const c = changeOf(r);
    expect(c.summary).toBe("Fix 1 overlapping caption");
    expect(applyCaptions(p, c)).toBe(true);
    expect(countOverlaps(p.cues)).toBe(0);
  });

  it("refuses fix_overlaps with no cues", () => {
    const p = makeProject();
    const r = planCaptions(p, { type: "fix_overlaps" });
    expect(r).toEqual({ refused: "There are no captions yet." });
  });

  it("refuses fix_overlaps with no overlaps", () => {
    const p = makeProject();
    p.cues = [cue("1", 0, 2, "a"), cue("2", 3, 5, "b")];
    const r = planCaptions(p, { type: "fix_overlaps" });
    expect(r).toEqual({ refused: "No captions overlap." });
  });

  it("deletes the nearest caption", () => {
    const p = makeProject();
    p.cues = [cue("1", 2, 4, "a"), cue("2", 5, 7, "b")];
    const r = planCaptions(p, { type: "delete_caption", at: "0:05.1" });
    const c = changeOf(r);
    expect(applyCaptions(p, c)).toBe(true);
    expect(p.cues.map((x) => x.id)).toEqual(["1"]);
  });

  it("refuses delete_caption far from any cue", () => {
    const p = makeProject();
    p.cues = [cue("1", 2, 4, "a"), cue("2", 5, 7, "b")];
    const r = planCaptions(p, { type: "delete_caption", at: "0:15" });
    expect(r).toEqual({ refused: "There is no caption at that time." });
  });

  it("removes all captions", () => {
    const p = makeProject();
    p.cues = [cue("1", 0, 2, "a")];
    const r = planCaptions(p, { type: "remove_captions" });
    const c = changeOf(r);
    expect(applyCaptions(p, c)).toBe(true);
    expect(p.cues).toEqual([]);
  });

  it("refuses regroup_captions out of range", () => {
    const p = makeProject();
    p.cues = [cue("1", 0, 2, "a")];
    const r = planCaptions(p, { type: "regroup_captions", words: 9 });
    expect(r).toEqual({ refused: "Captions can have 1 to 8 words each." });
  });

  it("refuses regroup_captions without word timings", () => {
    const p = makeProject();
    p.cues = [cue("1", 0, 2, "a")];
    const r = planCaptions(p, { type: "regroup_captions", words: 2 });
    expect(r).toEqual({ refused: "These captions have no word timings. Make captions again first." });
  });

  it("plans translate_captions", () => {
    const p = makeProject();
    p.cues = [cue("1", 0, 2, "a")];
    const r = planCaptions(p, { type: "translate_captions", to: "Spanish" });
    const c = changeOf(r);
    expect((c as { to: string }).to).toBe("es");
    expect(c.summary).toBe("Translate the captions to Spanish");
    expect(applyCaptions(p, c)).toBe(false);
  });

  it("refuses an unknown language", () => {
    const p = makeProject();
    p.cues = [cue("1", 0, 2, "a")];
    const r = planCaptions(p, { type: "translate_captions", to: "klingon" });
    expect(r).toEqual({ refused: "That language is not available." });
  });

  it("refuses original_captions when already original", () => {
    const p = makeProject();
    p.captions.showTranslated = false;
    const r = planCaptions(p, { type: "original_captions" });
    expect(r).toEqual({ refused: "The captions already show the original words." });
  });
});

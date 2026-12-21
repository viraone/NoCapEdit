import { describe, expect, it, beforeEach } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import { planPick, applyPick } from "@/lib/chat/areas/pickArea";
import { useCoachPick } from "@/lib/coach/pickForChat";
import { usePickAsk } from "@/lib/coach/pickAsk";

const makeProject = () => {
  const p = createProject({ name: "t" });
  p.clips = [{ ...createClip({ assetId: "a", name: "A", duration: 120, width: 1080, height: 1920, hasAudio: true }), id: "A" }];
  return p;
};

const LINES = [
  { start: 47, end: 50, text: "She got this new kind of filter" },
  { start: 50.2, end: 53, text: "and it completely gets rid of the smell." },
  { start: 70, end: 79, text: "The unit is powerful yet quiet." },
];

const PICK = {
  start: 0,
  end: 20,
  why: "",
  words: "",
  checks: [],
  pieces: [
    { start: 70, end: 79, words: "The unit is powerful yet quiet.", label: "Hook" },
    { start: 47, end: 50, words: "She got this new kind of filter" },
  ],
};

describe("pickArea", () => {
  beforeEach(() => {
    useCoachPick.setState({ picks: {} });
    usePickAsk.setState({ lines: {}, ask: null });
  });

  it("returns null for unknown type", () => {
    const p = makeProject();
    const r = planPick(p, { type: "cut" });
    expect(r).toBeNull();
  });

  it("refuses when no pick set", () => {
    const p = makeProject();
    const r = planPick(p, { type: "pick_opening", at: "0:47" });
    expect(r).toEqual({ refused: 'The coach has no pick on its card yet. Press "Let the AI pick the best part" in the TikTok coach first.' });
  });

  it("refuses when pick set but no lines", () => {
    const p = makeProject();
    useCoachPick.getState().set(p.id, PICK);
    const r = planPick(p, { type: "pick_opening", at: "0:47" });
    expect(r).toEqual({ refused: "The coach has not listened to this video yet." });
  });

  it("plans pick_opening with lines", () => {
    const p = makeProject();
    useCoachPick.getState().set(p.id, PICK);
    usePickAsk.getState().setLines(p.id, LINES);
    const r = planPick(p, { type: "pick_opening", at: "0:47", to: "0:53" });
    expect(r).toHaveProperty("change");
    if (r && "change" in r) {
      expect(r.change.type).toBe("pick_opening");
      expect(r.change.start).toBe(47);
      expect(r.change.end).toBe(53);
      expect(r.change.words).toBe("She got this new kind of filter and it completely gets rid of the smell.");
      expect(r.change.summary).toContain('Open the coach\'s pick on "She got this new kind of filter and it completely gets rid of the smell."');
      expect(r.change.summary).toContain("(from 0:47, 6 s)");
      expect(r.change.summary).toContain("nothing in your video is cut until you press Use these pieces");
      expect(r.change.summary).not.toContain("Heads up");
    }
  });

  it("refuses when line is already the Opening", () => {
    const p = makeProject();
    useCoachPick.getState().set(p.id, PICK);
    usePickAsk.getState().setLines(p.id, LINES);
    const r = planPick(p, { type: "pick_opening", at: "1:10" });
    expect(r).toEqual({ refused: "That line is already the Opening of the pick." });
  });

  it("refuses when no line starts at time", () => {
    const p = makeProject();
    useCoachPick.getState().set(p.id, PICK);
    usePickAsk.getState().setLines(p.id, LINES);
    const r = planPick(p, { type: "pick_opening", at: "0:20" });
    expect(r).toEqual({ refused: "No line of the video starts at 0:20." });
  });

  it("adds heads up when line breaks a rule", () => {
    const p = makeProject();
    useCoachPick.getState().set(p.id, PICK);
    usePickAsk.getState().setLines(p.id, [...LINES, { start: 90, end: 93, text: "My friend has three cats at home." }]);
    const r = planPick(p, { type: "pick_opening", at: "1:30" });
    expect(r).toHaveProperty("change");
    if (r && "change" in r) {
      expect(r.change.summary).toContain("Heads up, this line breaks a rule:");
    }
  });

  it("applyPick returns false", () => {
    const p = makeProject();
    const result = applyPick(p, { type: "pick_opening", summary: "", start: 0, end: 1, words: "" });
    expect(result).toBe(false);
  });
});

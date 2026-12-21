import { describe, expect, it } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import type { VideoProject, Clip, CaptionCue } from "@/lib/models/project";
import { planWholeEdit } from "@/lib/chat/wholeEdit";
import { guardOutbound, askedToPost, askedToExport, askedToSchedule } from "@/lib/chat/outboundGuard";
import type { BestPart } from "@/lib/chat/chatBridge";

function makeClip(name: string, inPoint: number, outPoint: number): Clip {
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
  return c;
}

function makeProject(overrides: Partial<VideoProject> = {}): VideoProject {
  const clips = [makeClip("main", 0, 60)];
  const cues: CaptionCue[] = [
    { id: "c1", start: 1, end: 3, text: "Hello everyone." },
    { id: "c2", start: 10, end: 13, text: "Here is how it works." },
    { id: "c3", start: 25, end: 28, text: "It really worked for me." },
  ];
  return createProject({ clips, cues, formatId: "widescreen", ...overrides });
}

const SAMPLE_PICK: BestPart = {
  start: 0,
  end: 35,
  why: "Strong opening and proof.",
  words: "Hello everyone. It really worked.",
  checks: [],
  pieces: [
    { start: 0, end: 10, words: "Hello everyone.", label: "Hook" },
    { start: 20, end: 35, words: "It really worked.", label: "Proof" },
  ],
};

describe("planWholeEdit", () => {
  it("good multi-step plan", () => {
    const p = makeProject();
    const raw = [
      { type: "fit_length", seconds: 30 },
      { type: "format", shape: "tiktok" },
      { type: "voice_loud" },
      { type: "caption_look", look: "hormozi" },
    ];
    const plan = planWholeEdit(p, raw, { askText: "make this a 30-second TikTok" });
    expect(plan.steps.length).toBe(4);
    expect(plan.refused.length).toBe(0);
    expect(plan.needsCaptionsFirst).toBe(false);
  });

  it("one impossible step", () => {
    const p = makeProject();
    const raw = [
      { type: "format", shape: "triangle" },
      { type: "voice_loud" },
      { type: "caption_look", look: "hormozi" },
    ];
    const plan = planWholeEdit(p, raw);
    expect(plan.steps.length).toBe(2);
    expect(plan.refused.length).toBe(1);
    expect(plan.refused[0]).toContain("shape");
  });

  it("empty plan", () => {
    const p = makeProject();
    const plan = planWholeEdit(p, []);
    expect(plan.steps.length).toBe(0);
    expect(plan.changes.length).toBe(0);
    expect(plan.refused.length).toBe(0);
    expect(plan.needsCaptionsFirst).toBe(false);
  });

  it("outbound guard refuses unasked post, export, and schedule", () => {
    const p = makeProject();
    const r1 = planWholeEdit(p, [
      { type: "post_reel", caption: "Hi" },
      { type: "fit_length", seconds: 30 },
    ], { askText: "make this a 30-second Reel" });
    expect(r1.refused.length).toBe(1);
    expect(r1.steps.length).toBe(1);
    expect(r1.steps[0].kind).toBe("change");

    const r2 = planWholeEdit(p, [{ type: "post_story" }], { askText: "make this ready to post" });
    expect(r2.refused.length).toBe(1);
    expect(r2.steps.length).toBe(0);

    const r3 = planWholeEdit(p, [{ type: "post_reel", caption: "Hi" }], { askText: "turn this into a Reel, don't post it" });
    expect(r3.refused.length).toBe(1);
    expect(r3.steps.length).toBe(0);

    const r4 = planWholeEdit(p, [
      { type: "export_video" },
      { type: "fit_length", seconds: 30 },
    ], { askText: "make this a 30-second TikTok" });
    expect(r4.refused.length).toBe(1);
    expect(r4.steps.length).toBe(1);

    const r5 = planWholeEdit(p, [{ type: "post_reel", caption: "Friday night" }], { askText: "Post this as a Reel now." });
    expect(r5.steps.length).toBe(1);
    expect(r5.refused.length).toBe(0);

    const r6 = planWholeEdit(p, [
      { type: "post_reel", caption: "Hi" },
      { type: "fit_length", seconds: 30 },
    ], { askText: "Make it 30s and post as a Reel now" });
    expect(r6.refused.length).toBe(1);
    expect(r6.refused[0]).toContain("Posting runs on its own");
    expect(r6.steps.length).toBe(1);
    expect(r6.steps[0].kind).toBe("change");

    expect(askedToPost("post this")).toBe(true);
    expect(askedToPost("don't post this")).toBe(false);
    expect(askedToExport("export this")).toBe(true);
    expect(askedToExport("don't export this")).toBe(false);
    expect(askedToSchedule("schedule this")).toBe(true);
    expect(askedToSchedule("don't schedule this")).toBe(false);

    const g = guardOutbound([{ type: "post_reel" }], "post this");
    expect(g.allowed.length).toBe(1);
    expect(g.refused.length).toBe(0);
  });

  it("wrong order on video with no captions puts make_captions first", () => {
    const p = makeProject({ cues: [] });
    const raw1 = [
      { type: "fit_length", seconds: 30 },
      { type: "format", shape: "tiktok" },
      { type: "make_captions" },
    ];
    const plan1 = planWholeEdit(p, raw1);
    expect(plan1.steps.length).toBe(3);
    expect(plan1.steps[0].kind).toBe("change");
    if (plan1.steps[0].kind === "change") {
      expect(plan1.steps[0].change.type).toBe("make_captions");
    }
    expect(plan1.steps[1].kind).toBe("deferred");
    if (plan1.steps[1].kind === "deferred") {
      expect(plan1.steps[1].type).toBe("fit_length");
    }
    expect(plan1.steps[2].kind).toBe("change");
    expect(plan1.needsCaptionsFirst).toBe(true);
    expect(plan1.refused.length).toBe(0);

    const raw2 = [
      { type: "fit_length", seconds: 30 },
      { type: "format", shape: "tiktok" },
    ];
    const plan2 = planWholeEdit(p, raw2);
    expect(plan2.steps.length).toBe(3);
    expect(plan2.steps[0].kind).toBe("change");
    if (plan2.steps[0].kind === "change") {
      expect(plan2.steps[0].change.type).toBe("make_captions");
    }
    expect(plan2.needsCaptionsFirst).toBe(true);

    const p20 = makeProject({ cues: [], clips: [makeClip("main", 0, 20)] });
    const raw3 = [{ type: "fit_length", seconds: 30 }];
    const plan3 = planWholeEdit(p20, raw3);
    expect(plan3.refused.length).toBe(1);
    expect(plan3.steps.length).toBe(0);
    expect(plan3.needsCaptionsFirst).toBe(false);
  });

  it("music with no music on project", () => {
    const p = makeProject();
    const raw1 = [
      { type: "add_music" },
      { type: "music_volume", percent: 50 },
    ];
    const plan1 = planWholeEdit(p, raw1);
    expect(plan1.steps.length).toBe(2);
    expect(plan1.steps[0].kind).toBe("change");
    expect(plan1.steps[1].kind).toBe("deferred");
    expect(plan1.refused.length).toBe(0);

    const raw2 = [{ type: "music_volume", percent: 50 }];
    const plan2 = planWholeEdit(p, raw2);
    expect(plan2.refused.length).toBe(1);
    expect(plan2.steps.length).toBe(0);
  });

  it("TikTok project uses coachPick when present and falls back to fit_length otherwise", () => {
    const p = makeProject({ formatId: "tiktok" });
    const raw = [{ type: "fit_length", seconds: 30 }, { type: "voice_loud" }];
    const plan1 = planWholeEdit(p, raw, { coachPick: SAMPLE_PICK });
    expect(plan1.steps.length).toBe(2);
    expect(plan1.steps[0].kind).toBe("coach_pick");
    expect(plan1.steps[1].kind).toBe("change");

    const plan2 = planWholeEdit(p, raw);
    expect(plan2.steps.length).toBe(2);
    expect(plan2.steps[0].kind).toBe("change");
    expect(plan2.steps[1].kind).toBe("change");
  });
});

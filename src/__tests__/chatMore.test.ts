import { describe, expect, it } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import { planMore, isMore, applyMore, actionsOf } from "@/lib/chat/more";
import { planChanges } from "@/lib/chat/planChanges";
import { applyChanges } from "@/lib/chat/applyChanges";

const makeClip = (id: string, duration: number, extra = {}) => ({
  ...createClip({
    assetId: "a",
    name: id,
    duration,
    width: 1920,
    height: 1080,
    hasAudio: true,
  }),
  id,
  ...extra,
});

const makeProject = (clips: ReturnType<typeof makeClip>[]) => {
  const p = createProject({ name: "t" });
  p.clips = clips;
  return p;
};

describe("more", () => {
  it("planMore returns null for unknown type", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    const result = planMore(p, { type: "nope" });
    expect(result).toBeNull();
  });

  it("planMore returns speed change", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    const result = planMore(p, { type: "speed", speed: 1.5 });
    expect(result).not.toBeNull();
    if (result && "change" in result) {
      expect(result.change.type).toBe("speed");
    }
  });

  it("isMore checks types", () => {
    expect(isMore({ type: "speed" })).toBe(true);
    expect(isMore({ type: "remove_piece" })).toBe(false);
  });

  it("applyMore applies speed change", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    const planResult = planMore(p, { type: "speed", speed: 1.5 });
    expect(planResult).not.toBeNull();
    if (!planResult || !("change" in planResult)) {
      throw new Error("Expected a change");
    }
    const speedChange = planResult.change;
    const count = applyMore(p, [{ type: "remove_piece" }, speedChange]);
    expect(count).toBe(1);
    expect(p.clips[0].speed).toBe(1.5);
    expect(p.clips[1].speed).toBe(1.5);
  });
});

describe("more through the planner", () => {
  it("plans and applies speed for a specific piece", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    const plan = planChanges(p, [{ type: "speed", speed: 1.5, piece: 1 }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("speed");
    expect(plan.refused).toHaveLength(0);
    applyChanges(p, plan.changes);
    expect(p.clips[0].speed).toBe(1.5);
    expect(p.clips[1].speed).toBe(1);
  });

  it("refuses out-of-range speed", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    const plan = planChanges(p, [{ type: "speed", speed: 9 }]);
    expect(plan.changes).toHaveLength(0);
    expect(plan.refused).toContain("Speed can be from 0.5 to 2 times.");
  });
});

describe("sound through more", () => {
  it("plans and applies piece_volume", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    const r = planMore(p, { type: "piece_volume", percent: 50 });
    if (!r || !("change" in r)) throw new Error("no change");
    const change = r.change;
    expect(change.type).toBe("piece_volume");
    expect(isMore(change)).toBe(true);
    const count = applyMore(p, [change]);
    expect(count).toBe(1);
    expect(p.clips[0].volume).toBe(0.5);
    expect(p.clips[1].volume).toBe(0.5);
  });

  it("refuses remove_music when there is no music", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    p.music = null;
    const r = planMore(p, { type: "remove_music" });
    expect(r).toEqual({ refused: "There is no music." });
  });

  it("actionsOf returns sound actions in order", () => {
    const result = actionsOf([{ type: "speed" }, { type: "clean_noise" }, { type: "original_sound" }]);
    expect(result).toHaveLength(2);
    expect(result.map((c) => c.type)).toEqual(["clean_noise", "original_sound"]);
  });

  it("plans clean_noise but applyMore returns 0", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    const r = planMore(p, { type: "clean_noise" });
    if (!r || !("change" in r)) throw new Error("no change");
    const change = r.change;
    expect(change.type).toBe("clean_noise");
    const count = applyMore(p, [change]);
    expect(count).toBe(0);
    expect(actionsOf([change])).toHaveLength(1);
  });
});

describe("captions through more", () => {
  it("plans and applies caption_place", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    const r = planMore(p, { type: "caption_place", where: "top" });
    if (!r || !("change" in r)) throw new Error("no change");
    const it = r.change;
    expect(it.type).toBe("caption_place");
    expect(isMore(it)).toBe(true);
    const count = applyMore(p, [it]);
    expect(count).toBe(1);
    expect(p.subtitleStyle.y).toBe(0.14);
  });

  it("plans translate_captions but applyMore returns 0", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    p.cues = [{ id: "c1", start: 0, end: 2, text: "hello" }];
    const r = planMore(p, { type: "translate_captions", to: "es" });
    if (!r || !("change" in r)) throw new Error("no change");
    const it = r.change;
    expect(it.type).toBe("translate_captions");
    const count = applyMore(p, [it]);
    expect(count).toBe(0);
    expect(actionsOf([it])).toHaveLength(1);
  });

  it("refuses fix_overlaps when there are no cues", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    const r = planMore(p, { type: "fix_overlaps" });
    expect(r).toEqual({ refused: "There are no captions yet." });
  });
});

describe("text, pictures and frame through more", () => {
  it("plans and applies add_text", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    const r = planMore(p, { type: "add_text", words: "HELLO" });
    if (!r || !("change" in r)) throw new Error("no change");
    const it = r.change;
    expect(it.type).toBe("add_text");
    const count = applyMore(p, [it]);
    expect(count).toBe(1);
    expect(p.overlays).toHaveLength(1);
  });

  it("plans and applies zoom_piece", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    const r = planMore(p, { type: "zoom_piece", zoom: 2, piece: 1 });
    if (!r || !("change" in r)) throw new Error("no change");
    const it = r.change;
    expect(it.type).toBe("zoom_piece");
    const count = applyMore(p, [it]);
    expect(count).toBe(1);
    expect(p.clips[0].zoom).toBe(2);
  });

  it("plans follow_person but applyMore returns 0", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    const r = planMore(p, { type: "follow_person" });
    if (!r || !("change" in r)) throw new Error("no change");
    const it = r.change;
    expect(it.type).toBe("follow_person");
    const count = applyMore(p, [it]);
    expect(count).toBe(0);
    expect(actionsOf([it])).toHaveLength(1);
  });

  it("refuses delete_picture when there is no picture", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    const r = planMore(p, { type: "delete_picture", picture: "P1" });
    expect(r).toEqual({ refused: "There is no picture with that number." });
  });
});

describe("files and run through more", () => {
  it("plans add_picture but applyMore returns 0", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    const r = planMore(p, { type: "add_picture" });
    if (!r || !("change" in r)) throw new Error("no change");
    const it = r.change;
    expect(it.type).toBe("add_picture");
    const count = applyMore(p, [it]);
    expect(count).toBe(0);
    expect(actionsOf([it])).toHaveLength(1);
  });

  it("plans run_tool but applyMore returns 0", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    const r = planMore(p, { type: "run_tool", what: "reels" });
    if (!r || !("change" in r)) throw new Error("no change");
    const it = r.change;
    expect(it.type).toBe("run_tool");
    expect(actionsOf([it])).toHaveLength(1);
  });

  it("plans stop_jobs but applyMore returns 0", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    const r = planMore(p, { type: "stop_jobs" });
    if (!r || !("change" in r)) throw new Error("no change");
    const it = r.change;
    expect(it.type).toBe("stop_jobs");
    expect(actionsOf([it])).toHaveLength(1);
  });

  it("refuses unstick when there is nothing on screen", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 3)]);
    const r = planMore(p, { type: "unstick", text: "T1" });
    expect(r).toEqual({ refused: "There is nothing on screen with that number." });
  });
});

import { describe, expect, it } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import { planMore, isMore, applyMore } from "@/lib/chat/more";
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

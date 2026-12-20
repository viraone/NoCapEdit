import { describe, expect, it } from "vitest";
import { createClip } from "@/lib/models/project";
import { runBetween, setRunFade, runHasFade } from "@/lib/edit/clipRun";

const clip = (id: string, duration: number, extra: Partial<ReturnType<typeof createClip>> = {}) => ({
  ...createClip({ assetId: "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  ...extra,
});

describe("clipRun", () => {
  const clips = () => [
    clip("a", 10),
    clip("b", 10),
    clip("c", 10),
    clip("d", 10),
  ];

  it("runBetween returns ids in timeline order for both click directions", () => {
    const c = clips();
    expect(runBetween(c, "c", "b")).toEqual(["b", "c"]);
    expect(runBetween(c, "b", "c")).toEqual(["b", "c"]);
    expect(runBetween(c, "a", "c")).toEqual(["a", "b", "c"]);
    expect(runBetween(c, "c", "a")).toEqual(["a", "b", "c"]);
  });

  it("runBetween returns empty array for unknown id or same id", () => {
    const c = clips();
    expect(runBetween(c, "a", "z")).toEqual([]);
    expect(runBetween(c, "z", "a")).toEqual([]);
    expect(runBetween(c, "a", "a")).toEqual([]);
  });

  it("setRunFade sets transition type on all joins inside the run except the last clip", () => {
    const c = clips();
    setRunFade(c, ["a", "b", "c"], "fade");
    expect(c[0].transition.type).toBe("fade");
    expect(c[1].transition.type).toBe("fade");
    expect(c[2].transition.type).toBe("none"); // last clip in run untouched
    expect(c[3].transition.type).toBe("none"); // outside run untouched
  });

  it("setRunFade does nothing if fewer than 2 ids found", () => {
    const c = clips();
    setRunFade(c, ["a"], "fade");
    expect(c[0].transition.type).toBe("none");
    setRunFade(c, ["a", "z"], "fade");
    expect(c[0].transition.type).toBe("none");
  });

  it("setRunFade can remove fades", () => {
    const c = clips();
    c[0].transition.type = "fade";
    c[1].transition.type = "fade";
    setRunFade(c, ["a", "b", "c"], "none");
    expect(c[0].transition.type).toBe("none");
    expect(c[1].transition.type).toBe("none");
    expect(c[2].transition.type).toBe("none");
  });

  it("runHasFade returns true if any join inside the run has a non-none transition", () => {
    const c = clips();
    expect(runHasFade(c, ["a", "b", "c"])).toBe(false);
    c[1].transition.type = "fade";
    expect(runHasFade(c, ["a", "b", "c"])).toBe(true);
    // last clip's transition doesn't count as it's outside the run's internal joins
    c[1].transition.type = "none";
    c[2].transition.type = "fade";
    expect(runHasFade(c, ["a", "b", "c"])).toBe(false);
  });

  it("setRunFade with fadeblack sets it on all joins inside the run and not the last clip", () => {
    const c = clips();
    setRunFade(c, ["a", "b", "c"], "fadeblack");
    expect(c[0].transition.type).toBe("fadeblack");
    expect(c[1].transition.type).toBe("fadeblack");
    expect(c[2].transition.type).toBe("none");
    expect(c[3].transition.type).toBe("none");
  });

  it("setRunFade with fadeblack replaces fade", () => {
    const c = clips();
    setRunFade(c, ["a", "b", "c"], "fade");
    setRunFade(c, ["a", "b", "c"], "fadeblack");
    expect(c[0].transition.type).toBe("fadeblack");
    expect(c[1].transition.type).toBe("fadeblack");
  });

  it("runHasFade is true for a run with fadeblack", () => {
    const c = clips();
    c[1].transition.type = "fadeblack";
    expect(runHasFade(c, ["a", "b", "c"])).toBe(true);
  });

  it("setRunFade with none removes a fadeblack", () => {
    const c = clips();
    setRunFade(c, ["a", "b", "c"], "fadeblack");
    setRunFade(c, ["a", "b", "c"], "none");
    expect(c[0].transition.type).toBe("none");
    expect(c[1].transition.type).toBe("none");
  });
});

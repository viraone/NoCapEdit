import { describe, expect, it } from "vitest";
import { planLook, applyLook } from "@/lib/chat/areas/lookArea";
import { createProject, createClip } from "@/lib/models/project";

const makeClip = (id: string, duration: number, extra = {}) => ({ ...createClip({ assetId: "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }), id, ...extra });
const makeProject = (clips: ReturnType<typeof makeClip>[]) => { const p = createProject({ name: "t" }); p.clips = clips; return p; };

describe("planLook", () => {
  it("warmer on a clip that already has brightness 0.2 keeps brightness", () => {
    const p = makeProject([makeClip("A", 4, { look: { lutAssetId: null, lutName: null, brightness: 0.2, contrast: 1, saturation: 1, warmth: 0 } })]);
    const res = planLook(p, { type: "colour_look", look: "warmer" });
    expect(res).not.toBeNull();
    if (!res || !("change" in res)) {
      throw new Error("expected a change");
    }
    applyLook(p, res.change);
    const clip = p.clips.find((c) => c.id === "A");
    expect(clip?.look?.warmth).toBe(0.3);
    expect(clip?.look?.brightness).toBe(0.2);
  });

  it("applying warmer twice gives warmth 0.6", () => {
    const p = makeProject([makeClip("A", 4)]);
    const res1 = planLook(p, { type: "colour_look", look: "warmer" });
    expect(res1).not.toBeNull();
    if (!res1 || !("change" in res1)) {
      throw new Error("expected a change");
    }
    applyLook(p, res1.change);
    const res2 = planLook(p, { type: "colour_look", look: "warmer" });
    expect(res2).not.toBeNull();
    if (!res2 || !("change" in res2)) {
      throw new Error("expected a change");
    }
    applyLook(p, res2.change);
    const clip = p.clips.find((c) => c.id === "A");
    expect(clip?.look?.warmth).toBe(0.6);
  });

  it("brighter lot applied many times clamps brightness at 1", () => {
    const p = makeProject([makeClip("A", 4)]);
    for (let i = 0; i < 20; i++) {
      const res = planLook(p, { type: "colour_look", look: "brighter", amount: "lot" });
      expect(res).not.toBeNull();
      if (!res || !("change" in res)) {
        throw new Error("expected a change");
      }
      applyLook(p, res.change);
    }
    const clip = p.clips.find((c) => c.id === "A");
    expect(clip?.look?.brightness).toBe(1);
  });

  it("black_and_white sets saturation 0; then brighter keeps saturation 0", () => {
    const p = makeProject([makeClip("A", 4)]);
    const res1 = planLook(p, { type: "colour_look", look: "black_and_white" });
    expect(res1).not.toBeNull();
    if (!res1 || !("change" in res1)) {
      throw new Error("expected a change");
    }
    applyLook(p, res1.change);
    const clip1 = p.clips.find((c) => c.id === "A");
    expect(clip1?.look?.saturation).toBe(0);
    const res2 = planLook(p, { type: "colour_look", look: "brighter" });
    expect(res2).not.toBeNull();
    if (!res2 || !("change" in res2)) {
      throw new Error("expected a change");
    }
    applyLook(p, res2.change);
    const clip2 = p.clips.find((c) => c.id === "A");
    expect(clip2?.look?.saturation).toBe(0);
  });

  it("normal on a clip with lutAssetId keeps lutAssetId and resets warmth/contrast", () => {
    const p = makeProject([makeClip("A", 4, { look: { lutAssetId: "lut1", lutName: "L", brightness: 0.5, contrast: 1.5, saturation: 0.5, warmth: 0.5 } })]);
    const res = planLook(p, { type: "colour_look", look: "normal" });
    expect(res).not.toBeNull();
    if (!res || !("change" in res)) {
      throw new Error("expected a change");
    }
    applyLook(p, res.change);
    const clip = p.clips.find((c) => c.id === "A");
    expect(clip?.look?.lutAssetId).toBe("lut1");
    expect(clip?.look?.warmth).toBe(0);
    expect(clip?.look?.contrast).toBe(1);
  });

  it("normal with no look anywhere is refused", () => {
    const p = makeProject([makeClip("A", 4)]);
    const res = planLook(p, { type: "colour_look", look: "normal" });
    expect(res).toEqual({ refused: "The colours have not been changed." });
  });

  it("piece 2 changes only the second clip", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 3)]);
    const res = planLook(p, { type: "colour_look", look: "warmer", piece: 2 });
    expect(res).not.toBeNull();
    if (!res || !("change" in res)) {
      throw new Error("expected a change");
    }
    applyLook(p, res.change);
    const a = p.clips.find((c) => c.id === "A");
    const b = p.clips.find((c) => c.id === "B");
    expect(a?.look).toBeUndefined();
    expect(b?.look?.warmth).toBe(0.3);
  });

  it("e.type zoom returns null", () => {
    const p = makeProject([makeClip("A", 4)]);
    expect(planLook(p, { type: "zoom" })).toBeNull();
  });

  it("look sparkly is refused", () => {
    const p = makeProject([makeClip("A", 4)]);
    const res = planLook(p, { type: "colour_look", look: "sparkly" });
    expect(res).not.toBeNull();
    if (res && "refused" in res) {
      expect(res.refused).toBeDefined();
    } else {
      throw new Error("expected a refusal");
    }
  });

  it("summary warmer little on piece 1", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 3)]);
    const res = planLook(p, { type: "colour_look", look: "warmer", amount: "little", piece: 1 });
    expect(res).not.toBeNull();
    if (!res || !("change" in res)) {
      throw new Error("expected a change");
    }
    expect(res.change.summary).toBe("Make the colours a little warmer on piece 1");
  });

  it("summary less_colour lot with no piece", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 3)]);
    const res = planLook(p, { type: "colour_look", look: "less_colour", amount: "lot" });
    expect(res).not.toBeNull();
    if (!res || !("change" in res)) {
      throw new Error("expected a change");
    }
    expect(res.change.summary).toBe("Much less colour on the whole video");
  });
});

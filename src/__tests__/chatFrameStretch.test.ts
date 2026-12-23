import { describe, expect, it } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import { planFrame, applyFrame, type FrameChange } from "@/lib/chat/areas/frameArea";
import { NOT_POSSIBLE } from "@/lib/chat/areas/shared";

const makeClip = (id: string) => ({ ...createClip({ assetId: "a", name: id, duration: 120, width: 1920, height: 1080, hasAudio: true }), id });
const makeProject = () => { const p = createProject({ name: "t" }); p.clips = [makeClip("A")]; p.formatId = "vertical"; return p; };
const changeOf = (r: ReturnType<typeof planFrame>): FrameChange => { if (!r || !("change" in r)) throw new Error("no change planned"); return r.change; };

describe("chatFrameStretch", () => {
  it("splits and fits whole picture on the middle clip", () => {
    const p = makeProject();
    const r = planFrame(p, { type: "frame_fit", mode: "whole", from: "1:16", to: "1:41" });
    applyFrame(p, changeOf(r));
    expect(p.clips.length).toBe(3);
    const middle = p.clips[1];
    expect(middle.inPoint).toBe(76);
    expect(middle.outPoint).toBe(101);
    expect(middle.zoom).toBeLessThan(1);
    expect(p.clips[0].zoom).toBe(1);
    expect(p.clips[2].zoom).toBe(1);
  });

  it("applies planned spans even if the clip start was cut after planning", () => {
    const p = makeProject();
    const r = planFrame(p, { type: "frame_fit", mode: "whole", from: "1:16", to: "1:41" });
    p.clips[0].inPoint = 4;
    applyFrame(p, changeOf(r));
    expect(p.clips.length).toBe(3);
    const middle = p.clips[1];
    expect(middle.inPoint).toBe(76);
    expect(middle.outPoint).toBe(101);
    expect(middle.zoom).toBeLessThan(1);
  });

  it("refuses reversed time range", () => {
    const p = makeProject();
    const r = planFrame(p, { type: "frame_fit", mode: "whole", from: "1:41", to: "1:16" });
    expect(r).toEqual({ refused: NOT_POSSIBLE });
  });
});

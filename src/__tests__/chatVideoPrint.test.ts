import { describe, expect, it } from "vitest";
import { videoPrint } from "@/lib/chat/planChanges";
import { createProject, createClip } from "@/lib/models/project";

const makeClip = (id: string, duration: number) => ({
  ...createClip({ assetId: "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
});

const make = () => {
  const p = createProject({ name: "t" });
  p.clips = [makeClip("A", 4), makeClip("B", 3)];
  return p;
};

describe("videoPrint", () => {
  it("is stable for identical projects", () => {
    const a = make();
    const b = structuredClone(a);
    expect(videoPrint(a)).toBe(videoPrint(b));
  });

  it("changes when transition type changes", () => {
    const a = make();
    const b = structuredClone(a);
    b.clips[0].transition.type = "fade";
    expect(videoPrint(a)).not.toBe(videoPrint(b));
  });

  it("changes when volume changes", () => {
    const a = make();
    const b = structuredClone(a);
    b.clips[0].volume = 0.5;
    expect(videoPrint(a)).not.toBe(videoPrint(b));
  });

  it("changes when zoom changes", () => {
    const a = make();
    const b = structuredClone(a);
    b.clips[0].zoom = 1.3;
    expect(videoPrint(a)).not.toBe(videoPrint(b));
  });

  it("changes when pan x changes", () => {
    const a = make();
    const b = structuredClone(a);
    b.clips[0].pan.x = 0.1;
    expect(videoPrint(a)).not.toBe(videoPrint(b));
  });

  it("changes when subtitleStyle uppercase changes", () => {
    const a = make();
    const b = structuredClone(a);
    b.subtitleStyle.uppercase = true;
    expect(videoPrint(a)).not.toBe(videoPrint(b));
  });

  it("changes when subtitleStyle y changes", () => {
    const a = make();
    const b = structuredClone(a);
    b.subtitleStyle.y += 0.1;
    expect(videoPrint(a)).not.toBe(videoPrint(b));
  });

  it("changes when formatId changes", () => {
    const a = make();
    const b = structuredClone(a);
    b.formatId = "different";
    expect(videoPrint(a)).not.toBe(videoPrint(b));
  });

  it("changes when speed changes", () => {
    const a = make();
    const b = structuredClone(a);
    b.clips[1].speed = 1.5;
    expect(videoPrint(a)).not.toBe(videoPrint(b));
  });

  it("changes when audioFx changes", () => {
    const a = make();
    const b = structuredClone(a);
    b.clips[0].audioFx = "loud";
    expect(videoPrint(a)).not.toBe(videoPrint(b));
  });
});

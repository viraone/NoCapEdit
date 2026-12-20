import { describe, expect, it } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import { reelFacts } from "@/lib/chat/reelFacts";

const makeProject = () => {
  const p = createProject({ name: "t" });
  p.clips = [{ ...createClip({ assetId: "a", name: "A", duration: 20, width: 1920, height: 1080, hasAudio: true }), id: "A" }];
  return p;
};

const picture = (id: string, name: string, start: number, end: number) => ({
  id,
  kind: "image",
  assetId: "img",
  name,
  start,
  end,
  x: 0.5,
  y: 0.4,
  width: 0.4,
  aspect: 1,
  opacity: 1,
  rotation: 0,
});

describe("reelFacts pictures", () => {
  it("does not contain Pictures on screen when there are no pictures", () => {
    const p = makeProject();
    const facts = reelFacts(p);
    expect(facts).not.toContain("Pictures on screen");
  });

  it("lists pictures sorted by start with P1, P2 labels", () => {
    const p = makeProject();
    p.overlays.push(picture("b", "second.png", 6, 9) as (typeof p.overlays)[number]);
    p.overlays.push(picture("a", "logo.png", 1, 5) as (typeof p.overlays)[number]);
    const facts = reelFacts(p);
    expect(facts).toContain("Pictures on screen:");
    expect(facts).toMatch(/- P1 [^\n]*logo\.png/);
    expect(facts).toMatch(/- P2 [^\n]*second\.png/);
  });

  it("facts text is identical before and after adding and removing a picture", () => {
    const p = makeProject();
    const before = reelFacts(p);
    p.overlays.push(picture("x", "logo.png", 6, 9) as (typeof p.overlays)[number]);
    p.overlays.pop();
    const after = reelFacts(p);
    expect(after).toBe(before);
  });
});

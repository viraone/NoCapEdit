import { describe, expect, it } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import { planPictures, applyPictures, screenPictures, type PicturesChange } from "@/lib/chat/areas/picturesArea";
import { NOT_POSSIBLE } from "@/lib/chat/areas/shared";

const makeProject = () => {
  const p = createProject({ name: "t" });
  p.clips = [{ ...createClip({ assetId: "a", name: "A", duration: 20, width: 1920, height: 1080, hasAudio: true }), id: "A" }];
  p.overlays.push({ id: "pic1", kind: "image", assetId: "img", name: "logo", start: 1, end: 5, x: 0.5, y: 0.4, width: 0.4, aspect: 1, opacity: 1, rotation: 0 } as (typeof p.overlays)[number]);
  return p;
};

const changeOf = (r: ReturnType<typeof planPictures>): PicturesChange => {
  if (!r || !("change" in r)) throw new Error("no change planned");
  return r.change;
};

describe("picturesArea", () => {
  it("returns null for an unknown type", () => {
    const p = makeProject();
    const r = planPictures(p, { type: "nope", picture: "P1" });
    expect(r).toBeNull();
  });

  it("plans and applies a picture_look", () => {
    const p = makeProject();
    const r = planPictures(p, { type: "picture_look", picture: "P1", size: 20, opacity: 50, layer: "behind", where: "top" });
    applyPictures(p, changeOf(r));
    const pic = screenPictures(p)[0];
    expect(pic.width).toBe(0.2);
    expect(pic.opacity).toBe(0.5);
    expect(pic.layer).toBe("behind");
    expect(pic.y).toBe(0.15);
  });

  it("refuses a picture number that does not exist", () => {
    const p = makeProject();
    const r = planPictures(p, { type: "picture_look", picture: "P3", size: 20 });
    expect(r).toEqual({ refused: "There is no picture with that number." });
  });

  it("refuses a picture_look with nothing given", () => {
    const p = makeProject();
    const r = planPictures(p, { type: "picture_look", picture: "P1" });
    expect(r).toEqual({ refused: NOT_POSSIBLE });
  });

  it("refuses a picture_look with an out-of-range size", () => {
    const p = makeProject();
    const r = planPictures(p, { type: "picture_look", picture: "P1", size: 500 });
    expect(r).toEqual({ refused: NOT_POSSIBLE });
  });

  it("plans and applies a picture_time", () => {
    const p = makeProject();
    const r = planPictures(p, { type: "picture_time", picture: "P1", to: "0:09" });
    applyPictures(p, changeOf(r));
    const pic = screenPictures(p)[0];
    expect(pic.start).toBe(1);
    expect(pic.end).toBe(9);
  });

  it("refuses a picture_time that is too short", () => {
    const p = makeProject();
    const r = planPictures(p, { type: "picture_time", picture: "P1", from: "0:04.8" });
    expect(r).toEqual({ refused: "That is too short to see." });
  });

  it("plans and applies a delete_picture", () => {
    const p = makeProject();
    const r = planPictures(p, { type: "delete_picture", picture: "P1" });
    applyPictures(p, changeOf(r));
    expect(screenPictures(p)).toEqual([]);
  });

  it("plans a cut_out_picture but does not apply it", () => {
    const p = makeProject();
    const r = planPictures(p, { type: "cut_out_picture", picture: "P1" });
    const change = changeOf(r);
    expect(change.summary).toBe("Remove the background of picture P1");
    expect(applyPictures(p, change)).toBe(false);
  });
});

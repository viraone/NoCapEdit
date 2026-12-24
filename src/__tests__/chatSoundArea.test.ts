import { describe, expect, it } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import { planSound, applySound, type SoundChange } from "@/lib/chat/areas/soundArea";
import { NOT_POSSIBLE } from "@/lib/chat/areas/shared";

const makeClip = (id: string, duration: number, extra = {}) => ({
  ...createClip({ assetId: "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  ...extra,
});
const makeProject = (clips: ReturnType<typeof makeClip>[]) => {
  const p = createProject({ name: "t" });
  p.clips = clips;
  return p;
};
const music = () => ({
  assetId: "m",
  name: "song",
  duration: 60,
  volume: 0.5,
  fadeIn: 0,
  fadeOut: 0,
  startOffset: 0,
  loop: false,
});
const changeOf = (r: ReturnType<typeof planSound>): SoundChange => {
  if (!r || !("change" in r)) {
    throw new Error("no change planned");
  }
  return r.change;
};

describe("planSound", () => {
  it("returns null for an unknown type", () => {
    const p = makeProject([makeClip("A", 10)]);
    expect(planSound(p, { type: "nope" })).toBeNull();
  });

  it("sets sound setting voice on all clips with audio", () => {
    const p = makeProject([
      makeClip("A", 10),
      makeClip("B", 5),
      makeClip("C", 5, { hasAudio: false }),
    ]);
    const r = planSound(p, { type: "sound_setting", setting: "voice" });
    const c = changeOf(r);
    expect((c as { clipIds: string[] }).clipIds).toEqual(["A", "B"]);
    expect(c.summary).toBe("Sound setting Voice on 2 clips");
    expect(applySound(p, c)).toBe(true);
    expect(p.clips[0].audioFx).toBe("voice");
    expect(p.clips[1].audioFx).toBe("voice");
    expect(p.clips[2].audioFx).toBeUndefined();
  });

  it("refuses sound setting off when none have audioFx", () => {
    const p = makeProject([makeClip("A", 10)]);
    const r = planSound(p, { type: "sound_setting", setting: "off" });
    expect(r).toEqual({ refused: "The sound is already set that way." });
  });

  it("refuses an unknown sound setting", () => {
    const p = makeProject([makeClip("A", 10)]);
    const r = planSound(p, { type: "sound_setting", setting: "x" });
    expect(r).toEqual({ refused: NOT_POSSIBLE });
  });

  it("sets piece volume on a single piece", () => {
    const p = makeProject([makeClip("A", 10), makeClip("B", 5)]);
    const r = planSound(p, { type: "piece_volume", percent: 150, piece: 2 });
    const c = changeOf(r);
    expect(c.summary).toBe("Sound of piece 2 at 150%");
    expect(applySound(p, c)).toBe(true);
    expect(p.clips[1].volume).toBe(1.5);
  });

  it("refuses piece volume out of range", () => {
    const p = makeProject([makeClip("A", 10)]);
    const r = planSound(p, { type: "piece_volume", percent: 300 });
    expect(r).toEqual({ refused: "Volume can be from 0 to 200 percent." });
  });

  it("refuses music fade without music", () => {
    const p = makeProject([makeClip("A", 10)]);
    const r = planSound(p, { type: "music_fade", in: 2 });
    expect(r).toEqual({ refused: "There is no music." });
  });

  it("sets both music fades", () => {
    const p = makeProject([makeClip("A", 10)]);
    p.music = music();
    const r = planSound(p, { type: "music_fade", in: 2, out: 3 });
    const c = changeOf(r);
    expect(c.summary).toBe("Fade the music: in over the first 2 s, out over the last 3 s");
    expect(applySound(p, c)).toBe(true);
    expect(p.music?.fadeIn).toBe(2);
    expect(p.music?.fadeOut).toBe(3);
  });

  it("changes only the given music fade", () => {
    const p = makeProject([makeClip("A", 10)]);
    p.music = music();
    const r = planSound(p, { type: "music_fade", in: 2 });
    const c = changeOf(r);
    expect(applySound(p, c)).toBe(true);
    expect(p.music?.fadeIn).toBe(2);
    expect(p.music?.fadeOut).toBe(0);
  });

  it("turns music duck on", () => {
    const p = makeProject([makeClip("A", 10)]);
    p.music = music();
    const r = planSound(p, { type: "music_duck", on: true });
    const c = changeOf(r);
    expect(c.summary).toBe("Music goes lower when someone talks");
    expect(applySound(p, c)).toBe(true);
    expect(p.music?.duck).toBe(true);
  });

  it("sets the music start offset", () => {
    const p = makeProject([makeClip("A", 10)]);
    p.music = music();
    const r = planSound(p, { type: "music_start", seconds: 12 });
    const c = changeOf(r);
    expect(c.summary).toBe("Song starts 12 s in");
    expect(applySound(p, c)).toBe(true);
    expect(p.music?.startOffset).toBe(12);
  });

  it("refuses a music start past the end", () => {
    const p = makeProject([makeClip("A", 10)]);
    p.music = music();
    const r = planSound(p, { type: "music_start", seconds: 70 });
    expect(r).toEqual({ refused: "That is past the end of the song." });
  });

  it("removes the music", () => {
    const p = makeProject([makeClip("A", 10)]);
    p.music = music();
    const r = planSound(p, { type: "remove_music" });
    const c = changeOf(r);
    expect(applySound(p, c)).toBe(true);
    expect(p.music).toBeNull();
  });

  it("plans clean noise on a piece and apply returns false", () => {
    const p = makeProject([makeClip("A", 10)]);
    const r = planSound(p, { type: "clean_noise", piece: 1 });
    const c = changeOf(r);
    expect(c.summary).toBe("Clean the background noise on piece 1");
    expect(applySound(p, c)).toBe(false);
  });

  it("refuses original sound when no clip has cleaned sound", () => {
    const p = makeProject([makeClip("A", 10)]);
    const r = planSound(p, { type: "original_sound" });
    expect(r).toEqual({ refused: "No clip has cleaned sound to take back." });
  });
});

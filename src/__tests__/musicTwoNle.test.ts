import { describe, expect, it } from "vitest";
import { createClip, createProject, type MusicTrack, type VideoProject } from "@/lib/models/project";
import { buildFcpxml, buildXmeml, planNle, type NleMedia } from "@/lib/export/nle";
import { timelineAssets } from "@/lib/export/nleBundle";
import { runPreflight, type PreflightEnv } from "@/lib/export/preflight";

const song = (assetId: string, extra: Partial<MusicTrack> = {}): MusicTrack => ({
  assetId, name: `Song ${assetId}`, duration: 30, volume: 0.5, fadeIn: 1, fadeOut: 2, startOffset: 0, loop: false, ...extra,
});
const media: Record<string, NleMedia> = {
  v: { path: "media/01 clip.mp4", duration: 10, hasVideo: true, hasAudio: false, width: 1920, height: 1080 },
  m1: { path: "media/02 one.mp3", duration: 30, hasVideo: false, hasAudio: true },
  m2: { path: "media/03 two.mp3", duration: 30, hasVideo: false, hasAudio: true },
};
const video = (extra: Partial<VideoProject> = {}): VideoProject => createProject({
  name: "Reel",
  clips: [createClip({ assetId: "v", name: "Clip", duration: 10, width: 1920, height: 1080, hasAudio: false })],
  ...extra,
});
const opts = { fps: 30, media };
describe("music2 in the editor timeline", () => {
  it("puts the second song on its own track from startAt to the video end", () => {
    const plan = planNle(video({ music: song("m1"), music2: song("m2", { startAt: 4, startOffset: 2 }) }), opts);
    const songs = plan.sounds.filter((s) => s.kind === "music");
    expect(songs).toHaveLength(2);
    expect(songs[0]).toMatchObject({ assetId: "m1", startF: 0, endF: 300, srcIn: 0 });
    expect(songs[1]).toMatchObject({ assetId: "m2", startF: 120, endF: 300, srcIn: 2, volume: 0.5, fadeIn: 1, fadeOut: 2 });
  });
  it("handles a short looping or cut second song like the first song", () => {
    const short = planNle(video({ music2: song("m2", { startAt: 2, duration: 4, loop: true }) }), opts);
    expect(short.sounds.find((s) => s.kind === "music")).toMatchObject({ startF: 60, endF: 180 });
    expect(short.notes).toContain("The song loops in the app; in the editor it plays once.");
    const cut = planNle(video({ music2: song("m2", { startAt: 2, pieces: [{ from: 1, to: 3 }, { from: 5, to: 8 }] }) }), opts);
    expect(cut.sounds.find((s) => s.kind === "music")?.srcIn).toBe(1);
    expect(cut.notes).toContain("The song was cut into pieces; the editor gets its first piece only.");
  });
  it("writes the second song as its own track and leaves a project without music2 byte for byte the same", () => {
    const plan = planNle(video({ music: song("m1"), music2: song("m2", { startAt: 4 }) }), opts);
    const fcpxml = buildFcpxml(plan);
    expect(fcpxml).toContain('<asset-clip ref="r_a3" lane="-2" offset="360000/90000s" name="Song m2" start="0s" duration="180/30s"');
    const xmeml = buildXmeml(plan);
    expect(xmeml.match(/<track premiereTrackType="Stereo">/g)).toHaveLength(2);
    expect(xmeml).toContain('<clipitem id="clipitem-s2">');
    expect(xmeml).toContain("<start>120</start>");
    expect(xmeml).toContain("<end>300</end>");
    const omitted = planNle(video({ music: song("m1") }), opts);
    const nulled = planNle({ ...video({ music: song("m1") }), music2: null }, opts);
    expect(buildFcpxml(nulled)).toBe(buildFcpxml(omitted));
    expect(buildXmeml(nulled)).toBe(buildXmeml(omitted));
  });
  it("lists the second song's file in the bundle assets", () => {
    const assets = timelineAssets(video({ music: song("m1"), music2: song("m2") }));
    expect(assets.map((a) => a.id)).toEqual(["v", "m1", "m2"]);
    expect(assets.find((a) => a.id === "m2")).toMatchObject({ kind: "audio", name: "Song m2", duration: 30 });
  });
  it("reports a missing second song by name in preflight", async () => {
    const env: PreflightEnv = { assetState: async (id) => (id === "m2" ? "missing" : "ok"), missingFonts: async () => [], context: () => { throw new Error("unused"); } };
    const issues = await runPreflight(video({ music2: song("m2", { name: "Second Song" }) }), env);
    expect(issues.map((i) => i.id)).toEqual(["media-missing"]);
    expect(issues[0].detail).toContain("Second Song");
  });
});

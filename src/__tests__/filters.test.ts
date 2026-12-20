import { describe, expect, it } from "vitest";
import { createClip } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";
import { computePlacement } from "@/lib/models/placement";
import { buildExportArgs, buildFilterGraph, buildInputArgs, cropRegion, ENHANCE_DENOISE, ENHANCE_SHARPEN, speedFilters, splitMusicSeek, type ExportFiles, type ExportPlan } from "@/lib/ffmpeg/filters";
import { DEFAULT_EXPORT_OPTIONS } from "@/lib/ffmpeg/exporter";

const frame = { width: 1080, height: 1920 };
function plan(clips: ReturnType<typeof createClip>[], extra: Partial<ExportPlan> = {}): ExportPlan {
  const layouts = layoutClips(clips);
  return {
    width: frame.width,
    height: frame.height,
    fps: 30,
    duration: layouts[layouts.length - 1].end,
    clips: layouts.map((layout, i) => ({
      inputIndex: i,
      layout,
      placement: computePlacement({ width: layout.clip.width, height: layout.clip.height }, layout.clip, frame),
      source: { width: layout.clip.width, height: layout.clip.height },
      hasAudio: layout.clip.hasAudio,
    })),
    overlayInput: null,
    framesInput: null,
    music: null,
    voiceovers: [],
    ...extra,
  };
}
const clip = (duration: number, extra = {}) => ({ ...createClip({ assetId: "a", name: "c", duration, width: 1920, height: 1080, hasAudio: true }), ...extra });

describe("speedFilters", () => {
  it("chains atempo within the 0.5–2 range", () => {
    expect(speedFilters(4, true)).toEqual(["atempo=2", "atempo=2"]);
    expect(speedFilters(0.25, true)).toEqual(["atempo=0.5", "atempo=0.5"]);
    expect(speedFilters(3, true)).toEqual(["atempo=2", "atempo=1.5"]);
    expect(speedFilters(1, true)).toEqual([]);
  });
  it("uses asetrate when pitch should follow speed", () => {
    expect(speedFilters(2, false)).toEqual(["asetrate=96000", "aresample=48000"]);
  });
});

describe("cropRegion", () => {
  it("returns an in-bounds crop for cover-fitted sources", () => {
    const p = computePlacement({ width: 1920, height: 1080 }, { zoom: 1, pan: { x: 0, y: 0 } }, frame);
    const c = cropRegion(p, { width: 1920, height: 1080 }, frame)!;
    expect(c).not.toBeNull();
    expect(c.w).toBeCloseTo(608, -1);
    expect(c.h).toBe(1080);
  });
  it("returns null when the frame shows padding", () => {
    const p = computePlacement({ width: 1920, height: 1080 }, { zoom: 0.5, pan: { x: 0, y: 0 } }, frame);
    expect(cropRegion(p, { width: 1920, height: 1080 }, frame)).toBeNull();
  });
});

describe("buildFilterGraph", () => {
  it("concatenates cuts and crossfades transitions", () => {
    const a = clip(4, { transition: { type: "fade", duration: 1 } });
    const b = clip(4);
    const c = clip(2);
    const { graph } = buildFilterGraph(plan([a, b, c]));
    expect(graph).toContain("xfade=transition=fade:duration=1:offset=3[vx1]");
    expect(graph).toContain("acrossfade=d=1");
    expect(graph).toContain("[vx1][v2]concat=n=2:v=1:a=0,fps=30[vx2]");
    expect(graph).toContain("[ax1][a2]concat=n=2:v=0:a=1[ax2]");
    expect(graph).toContain("[vx2]format=yuv420p,fps=30,tpad=stop_mode=clone:stop_duration=0.033333[vout]");
    expect(graph).toContain("[ax2]anull[aout]");
  });
  it("synthesises silence for clips without audio and mixes music", () => {
    const a = clip(3, { hasAudio: false });
    const { graph } = buildFilterGraph(plan([a], { music: { inputIndex: 1, volume: 0.4, fadeIn: 1, fadeOut: 2, segmentStart: 10, totalDuration: 13, headTrim: 0 } }));
    expect(graph).toContain("anullsrc=r=48000:cl=stereo,atrim=duration=3");
    expect(graph).toContain("volume=volume='0.4*clip(min((t+10)/1,(13-t-10)/2),0,1)':eval=frame");
    expect(graph).toContain("amix=inputs=2:duration=first:dropout_transition=0:normalize=0,anull[aout]");
  });
  it("drops the pre-roll used to warm up the MP3 decoder before a mid-file seek", () => {
    const a = clip(3, { hasAudio: false });
    const { graph } = buildFilterGraph(plan([a], { music: { inputIndex: 1, volume: 1, fadeIn: 0, fadeOut: 0, segmentStart: 20, totalDuration: 30, headTrim: 1 } }));
    expect(graph).toContain(`aresample=48000,${"aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo"},atrim=start=1,asetpts=PTS-STARTPTS,volume=`);
  });
  it("skips the atrim stage when there is no pre-roll to drop", () => {
    const a = clip(3, { hasAudio: false });
    const { graph } = buildFilterGraph(plan([a], { music: { inputIndex: 1, volume: 1, fadeIn: 0, fadeOut: 0, segmentStart: 0, totalDuration: 30, headTrim: 0 } }));
    expect(graph).not.toContain("atrim=start=");
  });
  it("stops the music where its trimmed tail ends", () => {
    const a = clip(10, { hasAudio: false });
    const { graph } = buildFilterGraph(plan([a], { music: { inputIndex: 1, volume: 1, fadeIn: 0, fadeOut: 2, segmentStart: 0, totalDuration: 6, headTrim: 0, playLength: 6 } }));
    expect(graph).toContain("(6-t-0)/2");
    expect(graph).toMatch(/atrim=duration=6,asetpts=PTS-STARTPTS\[mus\]/);
  });
  it("joins the stretches of a cut song before the gain and the mix", () => {
    const a = clip(10, { hasAudio: false });
    const { graph } = buildFilterGraph(plan([a], { music: { inputIndex: 1, volume: 1, fadeIn: 0, fadeOut: 0, segmentStart: 0, totalDuration: 10, headTrim: 0, parts: [{ inputIndex: 1, headTrim: 0, length: 4 }, { inputIndex: 2, headTrim: 1, length: 6 }] } }));
    expect(graph).toMatch(/\[1:a\]aresample=48000,[^;]*,asetpts=PTS-STARTPTS,atrim=duration=4,asetpts=PTS-STARTPTS\[mp0\]/);
    expect(graph).toMatch(/\[2:a\]aresample=48000,[^;]*,atrim=start=1,asetpts=PTS-STARTPTS,atrim=duration=6,asetpts=PTS-STARTPTS\[mp1\]/);
    expect(graph).toContain("[mp0][mp1]concat=n=2:v=0:a=1[mjoin]");
    expect(graph).toContain("[mjoin]volume=volume='1':eval=frame,atrim=duration=10,asetpts=PTS-STARTPTS[mus]");
  });
  it("reads a one-stretch cut song straight into the gain", () => {
    const a = clip(10, { hasAudio: false });
    const { graph } = buildFilterGraph(plan([a], { music: { inputIndex: 1, volume: 1, fadeIn: 0, fadeOut: 0, segmentStart: 0, totalDuration: 10, headTrim: 0, parts: [{ inputIndex: 1, headTrim: 0, length: 3 }] } }));
    expect(graph).not.toContain("concat");
    expect(graph).toContain("[mp0]volume=");
  });
  it("overlays the caption layer when present", () => {
    const { graph } = buildFilterGraph(plan([clip(3)], { overlayInput: 1 }));
    expect(graph).toContain("[v0][1:v]overlay=x=0:y=0:eof_action=repeat[vov]");
  });
  it("leaves scaling bicubic and adds no denoise or sharpening when Enhance is off", () => {
    for (const enhance of [undefined, false]) {
      const { graph } = buildFilterGraph(plan([clip(3)], enhance === undefined ? {} : { enhance }));
      expect(graph).toContain("flags=bicubic");
      expect(graph).not.toContain("hqdn3d");
      expect(graph).not.toContain("unsharp");
    }
  });
  it("denoises before scaling, scales with lanczos and sharpens the output when Enhance is on", () => {
    const { graph } = buildFilterGraph(plan([clip(3)], { enhance: true }));
    expect(graph).toContain("flags=lanczos");
    expect(graph).not.toContain("flags=bicubic");
    expect(graph).toContain(`${ENHANCE_DENOISE},setpts=(PTS-STARTPTS)`);
    expect(graph).toContain(`[v0]${ENHANCE_SHARPEN},format=yuv420p`);
  });
  it("denoises and sharpens compositor frames in the final pass", () => {
    const { graph } = buildFilterGraph(plan([clip(3)], { framesInput: 2, enhance: true }));
    expect(graph).toContain(`[vbase]${ENHANCE_DENOISE},${ENHANCE_SHARPEN},format=yuv420p`);
    expect(graph.match(/hqdn3d/g)).toHaveLength(1);
  });
});

describe("a fade after a plain cut", () => {
  it("normalises the timebase after the cut so the later fade can run", () => {
    const a = clip(4, { transition: { type: "none", duration: 0 } });
    const b = clip(4, { transition: { type: "fade", duration: 1 } });
    const c = clip(2, { transitionIn: 0.5 });
    const { graph } = buildFilterGraph(plan([a, b, c]));
    expect(graph).toContain("concat=n=2:v=1:a=0,fps=30[vx1]");
    expect(graph).toContain("[vx1][v2]xfade=transition=fade");
  });
  it("normalises the timebase after the cut even when the fade comes first", () => {
    const a = clip(4, { transition: { type: "fade", duration: 1 } });
    const b = clip(4, { transition: { type: "none", duration: 0 } });
    const c = clip(2, { transitionIn: 0 });
    const { graph } = buildFilterGraph(plan([a, b, c]));
    expect(graph).toContain("concat=n=2:v=1:a=0,fps=30[vx2]");
  });
});

describe("DEFAULT_EXPORT_OPTIONS", () => {
  it("leaves Enhance off by default", () => {
    expect(DEFAULT_EXPORT_OPTIONS.enhance).toBe(false);
  });
});

describe("compositor and mix inputs", () => {
  it("uses the frame sequence as the video base and mixes voice-overs", () => {
    const { graph } = buildFilterGraph(plan([clip(4), clip(4)], { framesInput: 2, voiceovers: [{ inputIndex: 3, headTrim: 0, delay: 1.5, volume: 1 }] }));
    expect(graph).toContain("[2:v]fps=30,format=yuv420p,setsar=1,trim=duration=8,setpts=PTS-STARTPTS[vbase]");
    expect(graph).not.toContain("xfade");
    expect(graph).toContain("[a0][a1]concat=n=2:v=0:a=1[ax1]");
    expect(graph).toContain("adelay=delays=1500:all=1");
    expect(graph).toContain("[ax1][vo0]amix=inputs=2");
  });
  it("prefers replacement audio inputs and tone-maps HDR sources", () => {
    const p = plan([clip(3)]);
    p.clips[0].audioInputIndex = 1;
    p.clips[0].hdr = true;
    const { graph } = buildFilterGraph(p);
    expect(graph).toContain("[1:a]asetpts=PTS-STARTPTS");
    expect(graph).toContain("[0:v]zscale=t=linear:npl=100");
  });
});

describe("splitMusicSeek", () => {
  it("seeks a second earlier than the real start and reports that second as the head to drop", () => {
    expect(splitMusicSeek(5)).toEqual({ inputSeek: 4, headTrim: 1 });
  });
  it("clamps the input seek at 0 and drops only what it actually seeked past", () => {
    expect(splitMusicSeek(0.4)).toEqual({ inputSeek: 0, headTrim: 0.4 });
    expect(splitMusicSeek(0)).toEqual({ inputSeek: 0, headTrim: 0 });
  });
});

describe("buildInputArgs music pre-roll", () => {
  const musicFiles = (seek: number): ExportFiles => ({ clips: [], overlayList: null, framesPattern: null, music: { path: "/mnt/music.mp3", seek, loop: false }, voiceovers: [], output: "out.mp4" });
  it("reads from the (already seeked-back) input seek through the segment plus the pre-roll it will drop", () => {
    const { inputSeek, headTrim } = splitMusicSeek(4);
    expect(headTrim).toBe(1);
    const p: ExportPlan = {
      width: frame.width,
      height: frame.height,
      fps: 30,
      duration: 10,
      clips: [],
      overlayInput: null,
      framesInput: null,
      music: { inputIndex: 0, volume: 1, fadeIn: 0, fadeOut: 0, segmentStart: 0, totalDuration: 10, headTrim },
      voiceovers: [],
    };
    const args = buildInputArgs(p, musicFiles(inputSeek));
    expect(args).toEqual(["-ss", "3", "-t", "12", "-i", "/mnt/music.mp3"]);
  });
});

describe("buildInputArgs cut music", () => {
  it("reads the file once per stretch, each from its own seek", () => {
    const p: ExportPlan = {
      width: frame.width,
      height: frame.height,
      fps: 30,
      duration: 10,
      clips: [],
      overlayInput: null,
      framesInput: null,
      music: { inputIndex: 0, volume: 1, fadeIn: 0, fadeOut: 0, segmentStart: 0, totalDuration: 10, headTrim: 0, parts: [{ inputIndex: 0, headTrim: 0, length: 4 }, { inputIndex: 1, headTrim: 1, length: 6 }] },
      voiceovers: [],
    };
    const files: ExportFiles = { clips: [], overlayList: null, framesPattern: null, music: null, musicParts: [{ path: "/mnt/m.mp3", seek: 0 }, { path: "/mnt/m.mp3", seek: 49 }], voiceovers: [], output: "out.mp4" };
    expect(buildInputArgs(p, files)).toEqual(["-ss", "0", "-t", "5", "-i", "/mnt/m.mp3", "-ss", "49", "-t", "8", "-i", "/mnt/m.mp3"]);
  });
});

describe("buildExportArgs", () => {
  it("seeks inputs by in/out points and maps the outputs", () => {
    const a = clip(10, { inPoint: 2, outPoint: 6 });
    const args = buildExportArgs(plan([a]), { clips: ["/mnt/clip0.mp4"], overlayList: null, framesPattern: null, music: null, voiceovers: [], output: "out.mp4" }, { preset: "veryfast", crf: 23 });
    expect(args.slice(0, 8)).toEqual(["-hide_banner", "-y", "-ss", "2", "-t", "4", "-i", "/mnt/clip0.mp4"]);
    expect(args).toContain("-filter_complex");
    expect(args[args.length - 1]).toBe("out.mp4");
    expect(args.join(" ")).toContain("-c:v libx264 -preset veryfast -crf 23");
  });
});

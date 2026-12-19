import { describe, expect, it } from "vitest";
import { createClip } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";
import { computePlacement } from "@/lib/models/placement";
import { buildFilterGraph, buildInputArgs, type ExportFiles, type ExportPlan, type MusicPlan } from "@/lib/ffmpeg/filters";

const frame = { width: 1080, height: 1920 };

const clip = (duration: number) => createClip({ assetId: "a", name: "c", duration, width: 1920, height: 1080, hasAudio: true });

function plan(extra: Partial<ExportPlan> = {}): ExportPlan {
  const clips = [clip(10)];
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

const song = (inputIndex: number, extra: Partial<MusicPlan> = {}): MusicPlan => ({
  inputIndex,
  volume: 0.4,
  fadeIn: 0,
  fadeOut: 0,
  segmentStart: 0,
  totalDuration: 10,
  headTrim: 0,
  ...extra,
});

describe("music2 in the export graph", () => {
  it("mixes both songs into the amix", () => {
    const p = plan({ music: song(1), music2: song(2) });
    const { graph } = buildFilterGraph(p);
    expect(graph).toContain("[1:a]aresample=48000");
    expect(graph).toContain("[2:a]aresample=48000");
    expect(graph).toContain("[mus]");
    expect(graph).toContain("[mus2]");
    expect(graph).toContain("[a0][mus][mus2]amix=inputs=3:duration=first:dropout_transition=0:normalize=0,anull[aout]");
  });

  it("delays a late song and ducks it after the adelay", () => {
    const p = plan({
      music2: song(1, {
        volume: 0.5,
        segmentStart: 0,
        projectStart: 5,
        delay: 2.5,
        duck: [{ start: 6, end: 7 }],
      }),
    });
    const { graph } = buildFilterGraph(p);
    expect(graph).toContain("adelay=delays=2500:all=1");
    const chain = graph.split(";").find((part) => part.includes("[mus2]"));
    expect(chain).toBeDefined();
    const adelayAt = chain!.indexOf("adelay=delays=2500:all=1");
    const duckAt = chain!.indexOf("volume=volume='1-0.75*clip(");
    expect(adelayAt).toBeGreaterThan(-1);
    expect(duckAt).toBeGreaterThan(adelayAt);
  });

  it("ducks a song on its own clock against project time", () => {
    const p = plan({
      music2: song(1, {
        segmentStart: 1,
        projectStart: 6,
        delay: 0,
        duck: [{ start: 6.5, end: 7 }],
      }),
    });
    const { graph } = buildFilterGraph(p);
    expect(graph).toContain("volume=volume='1-0.75*clip(clip(min((t-0.2)/0.3,(1.3-t)/0.3),0,1),0,1)':eval=frame");
  });

  it("puts inputs in order: first song, second song, voiceovers", () => {
    const p = plan({
      music: song(1),
      music2: song(2),
      voiceovers: [{ inputIndex: 3, headTrim: 0, delay: 0, volume: 1 }],
    });
    const files: ExportFiles = {
      clips: ["/clip0.mp4"],
      overlayList: null,
      framesPattern: null,
      music: { path: "/first.mp3", seek: 0, loop: false },
      music2: { path: "/second.mp3", seek: 0, loop: false },
      voiceovers: ["/vo.wav"],
      output: "/out.mp4",
    };
    const args = buildInputArgs(p, files);
    const iClip = args.indexOf("/clip0.mp4");
    const iFirst = args.indexOf("/first.mp3");
    const iSecond = args.indexOf("/second.mp3");
    const iVo = args.indexOf("/vo.wav");
    expect(iClip).toBeGreaterThanOrEqual(0);
    expect(iFirst).toBeGreaterThan(iClip);
    expect(iSecond).toBeGreaterThan(iFirst);
    expect(iVo).toBeGreaterThan(iSecond);
  });

  it("reads a cut second song once per stretch", () => {
    const p = plan({
      music2: song(1, { headTrim: 0, parts: [{ inputIndex: 1, headTrim: 0, length: 4 }, { inputIndex: 2, headTrim: 1, length: 6 }] }),
    });
    const files: ExportFiles = {
      clips: ["/clip0.mp4"],
      overlayList: null,
      framesPattern: null,
      music: null,
      music2: null,
      music2Parts: [{ path: "/second.mp3", seek: 0 }, { path: "/second.mp3", seek: 49 }],
      voiceovers: ["/vo.wav"],
      output: "/out.mp4",
    };
    const args = buildInputArgs(p, files);
    const iClip = args.indexOf("/clip0.mp4");
    expect(args.slice(iClip + 1)).toEqual([
      "-ss", "0", "-t", "5", "-i", "/second.mp3",
      "-ss", "49", "-t", "8", "-i", "/second.mp3",
      "-i", "/vo.wav",
    ]);
  });
});

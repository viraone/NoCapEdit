import { describe, it, expect } from "vitest";
import { buildFilterGraph, buildInputArgs, type ClipInputPlan, type ExportPlan } from "@/lib/ffmpeg/filters";
import { layoutClips } from "@/lib/models/timeline";
import { createClip } from "@/lib/models/project";

const placement = { scale: 1, dx: 0, dy: 0, dw: 1080, dh: 1920 };
const source = { width: 1080, height: 1920 };

function makeClipInputPlan(inputIndex: number, duration: number, hasAudio: boolean): ClipInputPlan {
  const clip = { ...createClip({ assetId: "a", name: `c${inputIndex}`, duration, width: 1080, height: 1920, hasAudio }), id: `c${inputIndex}` };
  const layout = layoutClips([clip])[0];
  return { inputIndex, layout, placement, source, hasAudio };
}

function makePlan(extra: Partial<ExportPlan> = {}): ExportPlan {
  return {
    width: 1080,
    height: 1920,
    fps: 30,
    duration: 10,
    clips: [makeClipInputPlan(0, 10, true)],
    overlayInput: null,
    framesInput: null,
    music: null,
    voiceovers: [],
    ...extra,
  };
}

describe("upper layer in export graph", () => {
  it("plan without upper has no v900 or [ua]", () => {
    const { graph } = buildFilterGraph(makePlan());
    expect(graph).not.toContain("v900");
    expect(graph).not.toContain("[ua]");
  });

  it("upper with audio adds picture and sound layers", () => {
    const upperClip = makeClipInputPlan(1, 5, true);
    const plan = makePlan({ upper: { clip: upperClip, offset: 2 } });
    const { graph } = buildFilterGraph(plan);
    expect(graph).toContain("[v900]setpts=PTS+2/TB[vup]");
    expect(graph).toContain("overlay=x=0:y=0:eof_action=pass:enable='between(t,2,7)'");
    expect(graph).toContain("adelay=delays=2000:all=1");
    expect(graph).toContain("[ua]");
    expect(graph).toContain("amix=inputs=2");
    expect(graph.indexOf("[vupo]")).toBeLessThan(graph.indexOf("[vout]"));
  });

  it("upper without audio adds no [ua] and no amix", () => {
    const upperClip = makeClipInputPlan(1, 5, false);
    const plan = makePlan({ upper: { clip: upperClip, offset: 2 } });
    const { graph } = buildFilterGraph(plan);
    expect(graph).not.toContain("[ua]");
    expect(graph).not.toContain("amix");
  });

  it("upper overlay is before the caption overlay", () => {
    const upperClip = makeClipInputPlan(1, 5, true);
    const plan = makePlan({ upper: { clip: upperClip, offset: 2 }, overlayInput: 2 });
    const { graph } = buildFilterGraph(plan);
    expect(graph.indexOf("[vupo]")).toBeLessThan(graph.indexOf("[vov]"));
  });

  it("framesInput skips picture work but keeps upper audio", () => {
    const upperClip = makeClipInputPlan(1, 5, true);
    const plan = makePlan({ upper: { clip: upperClip, offset: 2 }, framesInput: 1 });
    const { graph } = buildFilterGraph(plan);
    expect(graph).not.toContain("v900");
    expect(graph).toContain("[ua]");
  });

  it("buildInputArgs puts the upper input last", () => {
    const upperClip = makeClipInputPlan(1, 5, true);
    const plan = makePlan({ upper: { clip: upperClip, offset: 2 } });
    const files = {
      clips: ["/clip0.mp4"],
      overlayList: null,
      framesPattern: null,
      music: null,
      voiceovers: [],
      upper: "/upper.mp4",
      output: "/out.mp4",
    };
    const args = buildInputArgs(plan, files);
    expect(args.slice(-6)).toEqual(["-ss", "0", "-t", "5", "-i", "/upper.mp4"]);
    expect(args.indexOf("/clip0.mp4")).toBeLessThan(args.length - 1);
  });

  it("mainDuration shorter than duration pads picture and sound", () => {
    const upperClip = makeClipInputPlan(1, 5, true);
    const plan = makePlan({ upper: { clip: upperClip, offset: 2 }, mainDuration: 6, duration: 10 });
    const { graph } = buildFilterGraph(plan);
    expect(graph).toContain("tpad=stop_mode=add:stop_duration=4:color=black[vpad]");
    expect(graph).toContain("apad=pad_dur=4[apad]");
    const amixPart = graph.split(";").find((p) => p.includes("amix=inputs="));
    expect(amixPart).toBeDefined();
    expect(amixPart!.startsWith("[apad]")).toBe(true);
  });

  it("mainDuration equal to duration adds no padding", () => {
    const plan = makePlan({ mainDuration: 10, duration: 10 });
    const { graph } = buildFilterGraph(plan);
    expect(graph).not.toContain("tpad=stop_mode=add");
    expect(graph).not.toContain("apad");
  });

  it("absent mainDuration adds no padding", () => {
    const plan = makePlan();
    const { graph } = buildFilterGraph(plan);
    expect(graph).not.toContain("tpad=stop_mode=add");
    expect(graph).not.toContain("apad");
  });

  it("framesInput path pads audio only", () => {
    const plan = makePlan({ framesInput: 1, mainDuration: 6, duration: 10 });
    const { graph } = buildFilterGraph(plan);
    expect(graph).toContain("apad=pad_dur=4[apad]");
    expect(graph).not.toContain("tpad=stop_mode=add");
  });

  it("vpad pad comes before the layer-2 overlay", () => {
    const upperClip = makeClipInputPlan(1, 5, true);
    const plan = makePlan({ upper: { clip: upperClip, offset: 2 }, mainDuration: 6, duration: 10 });
    const { graph } = buildFilterGraph(plan);
    expect(graph.indexOf("[vpad]")).toBeLessThan(graph.indexOf("[vupo]"));
  });
});

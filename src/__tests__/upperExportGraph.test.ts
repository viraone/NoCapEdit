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
    const plan = makePlan({ uppers: [{ clip: upperClip, offset: 2 }] });
    const { graph } = buildFilterGraph(plan);
    expect(graph).toContain("[v900]setpts=PTS+2/TB[vup0]");
    expect(graph).toContain("overlay=x=0:y=0:eof_action=pass:enable='between(t,2,7)'");
    expect(graph).toContain("adelay=delays=2000:all=1");
    expect(graph).toContain("[ua0]");
    expect(graph).toContain("amix=inputs=2");
    expect(graph.indexOf("[vupo0]")).toBeLessThan(graph.indexOf("[vout]"));
  });

  it("upper without audio adds no [ua] and no amix", () => {
    const upperClip = makeClipInputPlan(1, 5, false);
    const plan = makePlan({ uppers: [{ clip: upperClip, offset: 2 }] });
    const { graph } = buildFilterGraph(plan);
    expect(graph).not.toContain("[ua]");
    expect(graph).not.toContain("amix");
  });

  it("upper overlay is before the caption overlay", () => {
    const upperClip = makeClipInputPlan(1, 5, true);
    const plan = makePlan({ uppers: [{ clip: upperClip, offset: 2 }], overlayInput: 2 });
    const { graph } = buildFilterGraph(plan);
    expect(graph.indexOf("[vupo0]")).toBeLessThan(graph.indexOf("[vov]"));
  });

  it("framesInput skips picture work but keeps upper audio", () => {
    const upperClip = makeClipInputPlan(1, 5, true);
    const plan = makePlan({ uppers: [{ clip: upperClip, offset: 2 }], framesInput: 1 });
    const { graph } = buildFilterGraph(plan);
    expect(graph).not.toContain("v900");
    expect(graph).toContain("[ua0]");
  });

  it("buildInputArgs puts the upper input last", () => {
    const upperClip = makeClipInputPlan(1, 5, true);
    const plan = makePlan({ uppers: [{ clip: upperClip, offset: 2 }] });
    const files = {
      clips: ["/clip0.mp4"],
      overlayList: null,
      framesPattern: null,
      music: null,
      voiceovers: [],
      uppers: ["/upper.mp4"],
      output: "/out.mp4",
    };
    const args = buildInputArgs(plan, files);
    expect(args.slice(-6)).toEqual(["-ss", "0", "-t", "5", "-i", "/upper.mp4"]);
    expect(args.indexOf("/clip0.mp4")).toBeLessThan(args.length - 1);
  });

  it("mainDuration shorter than duration pads picture and sound", () => {
    const upperClip = makeClipInputPlan(1, 5, true);
    const plan = makePlan({ uppers: [{ clip: upperClip, offset: 2 }], mainDuration: 6, duration: 10 });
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
    expect(graph).not.toContain("apad=pad_dur");
  });

  it("absent mainDuration adds no padding", () => {
    const plan = makePlan();
    const { graph } = buildFilterGraph(plan);
    expect(graph).not.toContain("tpad=stop_mode=add");
    expect(graph).not.toContain("apad=pad_dur");
  });

  it("framesInput path pads audio only", () => {
    const plan = makePlan({ framesInput: 1, mainDuration: 6, duration: 10 });
    const { graph } = buildFilterGraph(plan);
    expect(graph).toContain("apad=pad_dur=4[apad]");
    expect(graph).not.toContain("tpad=stop_mode=add");
  });

  it("vpad pad comes before the layer-2 overlay", () => {
    const upperClip = makeClipInputPlan(1, 5, true);
    const plan = makePlan({ uppers: [{ clip: upperClip, offset: 2 }], mainDuration: 6, duration: 10 });
    const { graph } = buildFilterGraph(plan);
    expect(graph.indexOf("[vpad]")).toBeLessThan(graph.indexOf("[vupo0]"));
  });

  it("two pieces produce both vup0 and vup1 with chained overlays", () => {
    const clip0 = makeClipInputPlan(1, 5, true);
    const clip1 = makeClipInputPlan(2, 5, true);
    const plan = makePlan({ uppers: [{ clip: clip0, offset: 0 }, { clip: clip1, offset: 4 }] });
    const { graph } = buildFilterGraph(plan);
    expect(graph).toContain("[vup0]");
    expect(graph).toContain("[vup1]");
    // The second overlay's first input is [vupo0]
    const secondOverlay = graph.split(";").find((p) => p.includes("[vup1]") && p.includes("overlay="));
    expect(secondOverlay).toBeDefined();
    expect(secondOverlay!.startsWith("[vupo0][vup1]")).toBe(true);
    // The final video label is [vupo1]
    expect(graph.indexOf("[vupo1]")).toBeLessThan(graph.indexOf("[vout]"));
  });

  it("two pieces with audio produce amix inputs=3 with ua0 and ua1", () => {
    const clip0 = makeClipInputPlan(1, 5, true);
    const clip1 = makeClipInputPlan(2, 5, true);
    const plan = makePlan({ uppers: [{ clip: clip0, offset: 0 }, { clip: clip1, offset: 4 }] });
    const { graph } = buildFilterGraph(plan);
    expect(graph).toContain("amix=inputs=3");
    expect(graph).toContain("[ua0]");
    expect(graph).toContain("[ua1]");
  });

  it("a piece with hasAudio false among two adds no [ua] for it", () => {
    const clip0 = makeClipInputPlan(1, 5, true);
    const clip1 = makeClipInputPlan(2, 5, false);
    const plan = makePlan({ uppers: [{ clip: clip0, offset: 0 }, { clip: clip1, offset: 4 }] });
    const { graph } = buildFilterGraph(plan);
    expect(graph).toContain("[ua0]");
    expect(graph).not.toContain("[ua1]");
  });

  it("buildInputArgs with two pieces ends with both -i entries in order", () => {
    const clip0 = makeClipInputPlan(1, 5, true);
    const clip1 = makeClipInputPlan(2, 5, true);
    const plan = makePlan({ uppers: [{ clip: clip0, offset: 0 }, { clip: clip1, offset: 4 }] });
    const files = {
      clips: ["/clip0.mp4"],
      overlayList: null,
      framesPattern: null,
      music: null,
      voiceovers: [],
      uppers: ["/u0.mp4", "/u1.mp4"],
      output: "/out.mp4",
    };
    const args = buildInputArgs(plan, files);
    // Last 12 args should be the two upper inputs
    const last12 = args.slice(-12);
    expect(last12).toEqual([
      "-ss", "0", "-t", "5", "-i", "/u0.mp4",
      "-ss", "0", "-t", "5", "-i", "/u1.mp4",
    ]);
  });

  it("empty uppers produces the same graph as no uppers", () => {
    const planNoUppers = makePlan();
    const planEmptyUppers = makePlan({ uppers: [] });
    const { graph: graphNo } = buildFilterGraph(planNoUppers);
    const { graph: graphEmpty } = buildFilterGraph(planEmptyUppers);
    expect(graphEmpty).toBe(graphNo);
  });

  it("clip audio chain includes asetpts, apad and atrim", () => {
    const plan = makePlan();
    const { graph } = buildFilterGraph(plan);
    expect(graph).toContain("asetpts=N/SR/TB,apad,atrim=duration=");
  });
});

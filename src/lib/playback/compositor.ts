/**
 * Compositor: draws a complete frame (video layer with native or GLSL
 * transitions, then stickers, text and captions) into any 2D context, in
 * frame coordinates. Shared by the live preview and the offline frame capture
 * used by the export pipeline, so both produce identical pixels.
 */
import type { UpperClip, VideoProject } from "@/lib/models/project";
import { drawOverlayLayer, type ElementRect, type Frame } from "@/lib/captions/renderer";
import { computePlacement } from "@/lib/models/placement";
import { layoutClips, locateFrame, projectDuration, toSourceTime, type ClipLayout } from "@/lib/models/timeline";
import { upperEnd, upperLayout, upperPieceAt, upperSourceTime } from "@/lib/models/upper";
import { getSharedGlRenderer, isGlTransition } from "@/lib/gl/transitions";
import { getPreset } from "@/lib/captions/presets";
import { preloadLotties } from "@/lib/lottie/registry";
import { getMatte } from "@/lib/matte/matte";
import type { EngineFrame } from "./engine";
import { drawUpperLayer, drawVideoFrame } from "./draw";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface CompositeOptions {
  includeCaptions?: boolean;
  includeOverlays?: boolean;
  images: (assetId: string) => CanvasImageSource | undefined;
}

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement | OffscreenCanvas; ctx: Ctx } {
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(w, h);
    return { canvas, ctx: canvas.getContext("2d")! };
  }
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext("2d")! };
}

export class Compositor {
  private scratch: { canvas: HTMLCanvasElement | OffscreenCanvas; ctx: Ctx }[] | null = null;
  frame: Frame;

  constructor(frame: Frame) {
    this.frame = frame;
  }

  setFrame(frame: Frame) {
    if (frame.width !== this.frame.width || frame.height !== this.frame.height) {
      this.frame = frame;
      this.scratch = null;
    }
  }

  private scratchCanvases() {
    if (!this.scratch) this.scratch = [makeCanvas(this.frame.width, this.frame.height), makeCanvas(this.frame.width, this.frame.height)];
    return this.scratch;
  }

  /** Draws the video layer; GLSL transitions render through WebGL when available. */
  private drawBase(ctx: Ctx, f: EngineFrame, behind?: (ctx: Ctx) => void) {
    if (f.secondary && f.primary && isGlTransition(f.transition)) {
      const gl = getSharedGlRenderer(this.frame.width, this.frame.height);
      if (gl) {
        const [a, b] = this.scratchCanvases();
        drawVideoFrame(a.ctx, this.frame, { ...f, primary: f.secondary, secondary: null, progress: 0, transition: "none" }, behind);
        drawVideoFrame(b.ctx, this.frame, { ...f, secondary: null, progress: 0, transition: "none" }, behind);
        try {
          const out = gl.render(f.transition, a.canvas as TexImageSource, b.canvas as TexImageSource, f.progress);
          ctx.drawImage(out, 0, 0, this.frame.width, this.frame.height);
          return;
        } catch {
          /* fall through to the 2D crossfade */
        }
      }
      drawVideoFrame(ctx, this.frame, { ...f, transition: "fade" }, behind);
      return;
    }
    drawVideoFrame(ctx, this.frame, f, behind);
  }

  /** Draws the video layer; GLSL transitions render through WebGL when available. */
  drawVideo(ctx: Ctx, f: EngineFrame, behind?: (ctx: Ctx) => void) {
    this.drawBase(ctx, f, behind);
    if (f.upper) drawUpperLayer(ctx, this.frame, f.upper);
  }

  /** Full composite for one frame. Returns element rectangles for hit-testing. */
  composite(ctx: Ctx, project: VideoProject, f: EngineFrame, opts: CompositeOptions): ElementRect[] {
    const hasBehind = opts.includeOverlays !== false && project.overlays.some((o) => o.layer === "behind");
    let behindRects: ElementRect[] = [];
    this.drawVideo(
      ctx,
      f,
      hasBehind ? (c) => void (behindRects = drawOverlayLayer(c, project, f.time, this.frame, { images: opts.images, includeOverlays: true, includeCaptions: false, layer: "behind" })) : undefined,
    );
    const front = drawOverlayLayer(ctx, project, f.time, this.frame, {
      images: opts.images,
      includeCaptions: opts.includeCaptions,
      includeOverlays: opts.includeOverlays,
    });
    return [...behindRects, ...front];
  }
}

// ---------------------------------------------------------------------------
// Offline, frame-accurate capture (used for export segments that need the
// compositor: GPU transitions, tracked overlays, animated reframing).
// ---------------------------------------------------------------------------

export interface CaptureOptions {
  project: VideoProject;
  /** Object URLs per asset id. */
  urls: Record<string, string>;
  frame: Frame;
  fps: number;
  from: number;
  to: number;
  images: (assetId: string) => CanvasImageSource | undefined;
  includeCaptions?: boolean;
  includeOverlays?: boolean;
  format?: "image/jpeg" | "image/png";
  quality?: number;
  onFrame: (data: Uint8Array, index: number, time: number) => Promise<void>;
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
}

function seekTo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    if (Math.abs(video.currentTime - time) < 0.0005 && video.readyState >= 2) return resolve();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      video.removeEventListener("seeked", finish);
      resolve();
    };
    video.addEventListener("seeked", finish);
    setTimeout(finish, 2000);
    video.currentTime = time;
  });
}

function loadVideo(url: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.preload = "auto";
    v.muted = true;
    v.playsInline = true;
    v.onloadeddata = () => resolve(v);
    v.onerror = () => reject(new Error("Could not load a clip for frame capture"));
    v.src = url;
  });
}

async function encode(canvas: HTMLCanvasElement | OffscreenCanvas, type: string, quality: number): Promise<Uint8Array> {
  const blob =
    canvas instanceof OffscreenCanvas
      ? await canvas.convertToBlob({ type, quality })
      : await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Frame encode failed"))), type, quality));
  return new Uint8Array(await blob.arrayBuffer());
}

/** Renders every frame in [from, to) at `fps` and hands the encoded image to `onFrame`. */
export async function captureFrames(o: CaptureOptions): Promise<number> {
  const layouts = layoutClips(o.project.clips);
  const projectTotal = layouts.length ? layouts[layouts.length - 1].end : 0;
  const uppers: UpperClip[] = o.project.uppers ?? [];
  const fullTotal = projectDuration(o.project.clips, uppers);
  const upperVideos = new Map<string, HTMLVideoElement>();
  const videos = new Map<string, HTMLVideoElement>();
  const compositor = new Compositor(o.frame);
  const { canvas, ctx } = makeCanvas(o.frame.width, o.frame.height);
  const format = o.format ?? "image/jpeg";
  const quality = o.quality ?? 0.92;
  const total = Math.max(0, Math.round((o.to - o.from) * o.fps));
  // Resources the synchronous renderer reads from caches must be ready up front.
  await preloadLotties(o.project.overlays.filter((ov) => ov.kind === "lottie").map((ov) => (ov as { assetId: string }).assetId));
  await Promise.all(o.project.clips.filter((c) => c.matte).map((c) => getMatte(c.matte!.assetId)));
  try {
    for (const l of layouts) {
      if (l.end <= o.from || l.start >= o.to) continue;
      const url = o.urls[l.clip.assetId];
      if (!url) throw new Error("A clip's media is missing");
      videos.set(l.clip.id, await loadVideo(url));
    }
    for (const piece of uppers) {
      if (upperEnd(piece) > o.from && piece.start < o.to) {
        const assetId = piece.clip.assetId;
        if (!upperVideos.has(assetId)) {
          const url = o.urls[assetId];
          if (!url) throw new Error("A clip's media is missing");
          upperVideos.set(assetId, await loadVideo(url));
        }
      }
    }
    const videoFor = (l: ClipLayout) => videos.get(l.clip.id) ?? null;
    for (let i = 0; i < total; i++) {
      if (o.signal?.aborted) throw new DOMException("Capture cancelled", "AbortError");
      const time = o.from + i / o.fps;
      const inTail = fullTotal > projectTotal + 1e-6 && time >= projectTotal - 1e-6;
      const loc = inTail ? null : locateFrame(layouts, Math.min(time, o.to - 1e-4));
      let f: EngineFrame = { time, primary: null, secondary: null, progress: 0, transition: "none" };
      if (loc) {
        const pv = videoFor(loc.primary);
        const sv = loc.secondary ? videoFor(loc.secondary) : null;
        if (pv) await seekTo(pv, toSourceTime(loc.primary, time));
        if (sv && loc.secondary) await seekTo(sv, toSourceTime(loc.secondary, time));
        f = {
          time,
          primary: pv ? { video: pv, layout: loc.primary } : null,
          secondary: sv && loc.secondary ? { video: sv, layout: loc.secondary } : null,
          progress: loc.progress,
          transition: loc.secondary ? loc.secondary.clip.transition.type : "none",
        };
      }
      const piece = upperPieceAt(uppers, time);
      if (piece) {
        const el = upperVideos.get(piece.clip.assetId);
        if (el) {
          await seekTo(el, upperSourceTime(piece, time));
          f = { ...f, upper: { video: el, layout: upperLayout(piece) } };
        }
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      compositor.composite(ctx, o.project, f, { images: o.images, includeCaptions: o.includeCaptions, includeOverlays: o.includeOverlays });
      await o.onFrame(await encode(canvas, format, quality), i, time);
      o.onProgress?.(i + 1, total);
    }
    return total;
  } finally {
    for (const v of videos.values()) {
      v.removeAttribute("src");
      v.load();
    }
    for (const v of upperVideos.values()) {
      v.removeAttribute("src");
      v.load();
    }
  }
}

/** True when a project segment needs the compositor (something xfade cannot do). */
export function needsCompositor(project: VideoProject, from: number, to: number): boolean {
  const layouts = layoutClips(project.clips);
  for (const l of layouts) {
    if (l.transitionOut > 0 && isGlTransition(l.clip.transition.type)) {
      const tStart = l.end - l.transitionOut;
      if (tStart < to && l.end > from) return true;
    }
    const clip = l.clip as { reframe?: unknown; matte?: unknown };
    if ((clip.reframe || clip.matte) && l.start < to && l.end > from) return true;
  }
  for (const ov of project.overlays as Array<{ start: number; end: number; track?: unknown; kind?: string; animation?: string; layer?: string }>) {
    if ((ov.track || ov.kind === "lottie" || (ov.animation && ov.animation !== "none") || ov.layer === "behind") && ov.start < to && ov.end > from) return true;
  }
  // Animated caption presets change every frame, which the PNG overlay stream cannot express.
  const preset = getPreset(project.subtitleStyle.presetId);
  if (project.captions.visible && preset.animation && project.subtitleStyle.highlight && project.cues.some((c) => c.start < to && c.end > from)) return true;
  return false;
}

export { computePlacement };

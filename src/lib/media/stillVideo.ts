/**
 * Turns a still image (flyer, poster, screenshot) into a short silent video
 * clip so it can sit on the timeline like any recording. The image is decoded
 * in the browser (any format the browser reads), scaled to at most 1920 px on
 * its long side with even dimensions, handed to ffmpeg.wasm as a PNG and
 * looped into an H.264 MP4 at the requested length.
 */
import { ffmpegEngine } from "@/lib/ffmpegEngine";
import { stillVideoFast } from "@/lib/media/stillFast";
import { needsStoryFit, flatBackground, blankRuns, chooseCuts, layoutStrips } from "@/lib/media/storyFit";

export const STILL_SECONDS = 12;
export const STILL_FPS = 30;
const MAX_SIDE = 1920;

export function isImageFile(file: File): boolean {
  return file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp|avif|heic)$/i.test(file.name);
}

async function decodeToCanvas(file: File): Promise<OffscreenCanvas> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const width = Math.max(2, Math.round((bmp.width * scale) / 2) * 2);
  const height = Math.max(2, Math.round((bmp.height * scale) / 2) * 2);
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bmp, 0, 0, width, height);
  bmp.close();
  return canvas;
}

async function canvasToPng(canvas: OffscreenCanvas): Promise<Uint8Array> {
  const blob = await canvas.convertToBlob({ type: "image/png" });
  return new Uint8Array(await blob.arrayBuffer());
}

function fitToFrame(src: OffscreenCanvas, frame: { width: number; height: number }): OffscreenCanvas {
  if (!needsStoryFit(src.width, src.height, frame.width, frame.height)) return src;

  const out = new OffscreenCanvas(frame.width, frame.height);
  const ctx = out.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";

  const pixels = src.getContext("2d")!.getImageData(0, 0, src.width, src.height);
  const bg = flatBackground(pixels);

  if (bg) {
    ctx.fillStyle = `rgb(${bg[0]}, ${bg[1]}, ${bg[2]})`;
    ctx.fillRect(0, 0, frame.width, frame.height);
    const cuts = chooseCuts(blankRuns(pixels, bg), src.height);
    const { dx, dw, strips } = layoutStrips(src.width, src.height, cuts, frame.width, frame.height);
    for (const s of strips) {
      ctx.drawImage(src, 0, s.sy, src.width, s.sh, dx, s.dy, dw, s.dh);
    }
  } else {
    const cover = Math.max(frame.width / src.width, frame.height / src.height);
    const tinyW = Math.round(frame.width / 30);
    const tinyH = Math.round(frame.height / 30);
    const tiny = new OffscreenCanvas(tinyW, tinyH);
    const tctx = tiny.getContext("2d")!;
    const scaledW = (src.width * cover) / 30;
    const scaledH = (src.height * cover) / 30;
    const offsetX = (tinyW - scaledW) / 2;
    const offsetY = (tinyH - scaledH) / 2;
    tctx.drawImage(src, offsetX, offsetY, scaledW, scaledH);

    let soft = tiny;
    while (soft.width * 2 < frame.width) {
      const next = new OffscreenCanvas(soft.width * 2, soft.height * 2);
      const nctx = next.getContext("2d")!;
      nctx.imageSmoothingQuality = "high";
      nctx.drawImage(soft, 0, 0, next.width, next.height);
      soft = next;
    }
    ctx.drawImage(soft, 0, 0, frame.width, frame.height);
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.fillRect(0, 0, frame.width, frame.height);

    const contain = Math.min(frame.width / src.width, frame.height / src.height);
    const drawW = src.width * contain;
    const drawH = src.height * contain;
    const drawX = (frame.width - drawW) / 2;
    const drawY = (frame.height - drawH) / 2;
    ctx.drawImage(src, drawX, drawY, drawW, drawH);
  }

  return out;
}

export interface StillVideoOptions {
  seconds?: number;
  fps?: number;
  onStatus?: (message: string) => void;
  /** Make the picture this shape first, without cropping it */
  frame?: { width: number; height: number };
}

/** Renders `file` into an MP4 File named after the image. */
export async function imageToStillVideo(file: File, opts: StillVideoOptions = {}): Promise<File> {
  const seconds = opts.seconds ?? STILL_SECONDS;
  const fps = opts.fps ?? STILL_FPS;
  opts.onStatus?.(`Preparing ${file.name}`);
  const decoded = await decodeToCanvas(file);
  const canvas = opts.frame ? fitToFrame(decoded, opts.frame) : decoded;
  // The browser's own video encoder first: seconds instead of minutes, and no ffmpeg download.
  opts.onStatus?.(`Rendering ${file.name} as a ${formatSeconds(seconds)} clip`);
  const fast = await stillVideoFast(canvas, seconds, fps, file.name, opts.onStatus);
  if (fast) return fast;
  const png = await canvasToPng(canvas);
  await ffmpegEngine.load((m) => opts.onStatus?.(m));
  const ffmpeg = ffmpegEngine.instance;
  const input = `/still_${Date.now().toString(36)}.png`;
  const output = `/still_${Date.now().toString(36)}.mp4`;
  await ffmpeg.writeFile(input, png);
  try {
    opts.onStatus?.(`Rendering ${file.name} as a ${formatSeconds(seconds)} clip`);
    const code = await ffmpegEngine.exec([
      "-hide_banner", "-y",
      // One decoder thread is plenty for a single image.
      "-threads", "1", "-loop", "1", "-framerate", String(fps), "-t", String(seconds), "-i", input,
      "-an", "-vf", "format=yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", String(fps),
      "-movflags", "+faststart", output,
    ]);
    if (code !== 0) throw new Error(`Could not render the image as a clip.\n${ffmpegEngine.recentLogs()}`);
    const data = (await ffmpeg.readFile(output)) as Uint8Array;
    const name = `${file.name.replace(/\.[^.]+$/, "")}.mp4`;
    return new File([new Uint8Array(data)], name, { type: "video/mp4" });
  } finally {
    await ffmpeg.deleteFile(input).catch(() => undefined);
    await ffmpeg.deleteFile(output).catch(() => undefined);
  }
}

/** Videos pass through; images become still clips. */
export async function toClipFile(file: File, onStatus?: (message: string) => void, frame?: { width: number; height: number }): Promise<File> {
  return isImageFile(file) ? imageToStillVideo(file, { onStatus, frame }) : file;
}

/** 346.0160701156006 → "5:46", 12 → "0:12": a length a person can read in a status line. */
function formatSeconds(seconds: number): string {
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

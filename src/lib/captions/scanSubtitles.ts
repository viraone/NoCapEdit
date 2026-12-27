import type { VideoProject } from "@/lib/models/project";
import { layoutClips, locateFrame, toSourceTime, type ClipLayout } from "@/lib/models/timeline";
import { getAsset } from "@/lib/storage/db";
import { seekFrame } from "@/lib/media/seekFrame";
import { withBase } from "@/lib/basePath";
import { pickSampleMoments, pickTimelineMoments, judgeOnScreenText, judgeChangingSubtitles, type ScanVerdict } from "./onScreenText";

const FRAME_WIDTH = 720;
const DEFAULT_TIMEOUT_MS = 90_000;
const LOAD_TIMEOUT_MS = 20_000;
const SEEK_TIMEOUT_MS = 15_000;

function isEnglish(lang: string | undefined): boolean {
  const l = (lang ?? "").trim().toLowerCase();
  return l === "" || l === "auto" || l.startsWith("en");
}

function abortError(): DOMException {
  return new DOMException("Aborted", "AbortError");
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortError();
}

function loadVideo(url: string, signal?: AbortSignal): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    let settled = false;
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      video.onloadeddata = null;
      video.onerror = null;
    };
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn();
    };
    const timer = setTimeout(() => {
      video.removeAttribute("src");
      video.load();
      finish(() => reject(new Error("The browser took too long to open the video")));
    }, LOAD_TIMEOUT_MS);
    const onAbort = () => {
      video.removeAttribute("src");
      video.load();
      finish(() => reject(abortError()));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    video.onloadeddata = () => finish(() => resolve(video));
    video.onerror = () => {
      video.removeAttribute("src");
      video.load();
      finish(() => reject(new Error("Could not load video")));
    };
    video.src = url;
  });
}

function releaseVideo(video: HTMLVideoElement): void {
  video.removeAttribute("src");
  video.load();
}

/** Draw the raw source frame scaled to ~FRAME_WIDTH wide, keeping the aspect ratio. */
function drawFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement): boolean {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return false;
  const scale = Math.min(1, FRAME_WIDTH / vw);
  const w = Math.max(1, Math.round(vw * scale));
  const h = Math.max(1, Math.round(vh * scale));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(video, 0, 0, w, h);
  return true;
}

/** White/yellow letters (red and green both >= 200) become black on a white field. */
function brightLettersCopy(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const w = canvas.width;
  const h = canvas.height;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const octx = out.getContext("2d")!;
  octx.fillStyle = "#fff";
  octx.fillRect(0, 0, w, h);
  const src = canvas.getContext("2d")!.getImageData(0, 0, w, h).data;
  const img = octx.createImageData(w, h);
  const d = img.data;
  for (let i = 0; i < src.length; i += 4) {
    const bright = src[i] >= 200 && src[i + 1] >= 200;
    const v = bright ? 0 : 255;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  octx.putImageData(img, 0, 0);
  return out;
}

interface OcrWorker {
  recognize: (image: HTMLCanvasElement) => Promise<{ data: { text: string } }>;
  setParameters: (params: Record<string, unknown>) => Promise<void>;
  terminate: () => Promise<void>;
}

function ocrPaths(): { workerPath: string; corePath: string; langPath: string } {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return {
    workerPath: `${origin}${withBase("/ocr/worker.min.js")}`,
    corePath: `${origin}${withBase("/ocr")}`,
    langPath: `${origin}${withBase("/ocr")}`,
  };
}

/** Load tesseract.js from our own site so nothing is fetched from a CDN. */
async function loadWorker(signal?: AbortSignal): Promise<OcrWorker> {
  const mod = (await import("tesseract.js")) as unknown as {
    createWorker: (lang: string, oem: number, opts: Record<string, unknown>) => Promise<OcrWorker>;
  };
  const paths = ocrPaths();
  const workerPromise = mod.createWorker("eng", 1, {
    workerPath: paths.workerPath,
    corePath: paths.corePath,
    langPath: paths.langPath,
    workerBlobURL: false,
    gzip: true,
  });
  let onAbort: (() => void) | undefined;
  const abortPromise = new Promise<never>((_, reject) => {
    if (!signal) return;
    if (signal.aborted) return reject(abortError());
    onAbort = () => reject(abortError());
    signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    const worker = await Promise.race([workerPromise, abortPromise]);
    if (onAbort) signal?.removeEventListener("abort", onAbort);
    return worker;
  } catch (e) {
    if (onAbort) signal?.removeEventListener("abort", onAbort);
    // A worker that finishes loading after we gave up must still be terminated.
    workerPromise.then((w) => void w.terminate().catch(() => undefined)).catch(() => undefined);
    throw e;
  }
}

export async function scanForSubtitles(
  project: VideoProject,
  opts: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void; timeoutMs?: number } = {},
): Promise<ScanVerdict | null> {
  const { signal, onProgress } = opts;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  if (!isEnglish(project.captions.sourceLanguage)) return null;

  const layouts = layoutClips(project.clips);
  const cueMoments = pickSampleMoments(project.cues, 8);
  const hasCues = cueMoments.length >= 3;
  const totalDuration = layouts.reduce((max, l) => Math.max(max, l.end), 0);
  const moments = hasCues ? cueMoments : pickTimelineMoments(totalDuration, 6);
  if (moments.length < 3) return null;

  const targets = moments
    .map((m) => {
      const loc = locateFrame(layouts, m.time);
      if (!loc || loc.primary.clip.still) return null;
      return { clip: loc.primary.clip, layout: loc.primary, sourceTime: toSourceTime(loc.primary, m.time), heard: m.heard };
    })
    .filter((t): t is { clip: ClipLayout["clip"]; layout: ClipLayout; sourceTime: number; heard: string } => t !== null);
  if (targets.length < 3) return null;

  const total = targets.length;
  let done = 0;
  const frames: { heard: string; seen: string }[] = [];
  const videos = new Map<string, HTMLVideoElement>();
  const urls = new Set<string>();
  let worker: OcrWorker | null = null;
  let timedOut = false;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  const abortController = new AbortController();
  const abortPromise = new Promise<never>((_, reject) => {
    if (!signal) return;
    if (signal.aborted) {
      abortController.abort();
      return reject(abortError());
    }
    onAbort = () => {
      abortController.abort();
      reject(abortError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      abortController.abort();
      reject(new Error("scan timed out"));
    }, timeoutMs);
  });

  const cleanup = async () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    if (onAbort) signal?.removeEventListener("abort", onAbort);
    for (const v of videos.values()) releaseVideo(v);
    videos.clear();
    for (const u of urls) URL.revokeObjectURL(u);
    urls.clear();
    if (worker) {
      const w = worker;
      worker = null;
      try {
        await w.terminate();
      } catch {
        // ignore
      }
    }
  };

  const run = async (): Promise<ScanVerdict | null> => {
    throwIfAborted(signal);
    worker = await loadWorker(abortController.signal);
    if (stopped) throw abortError();
    // debug_file keeps the reader's "Estimating resolution" chatter out of the console.
    await worker.setParameters({ tessedit_pageseg_mode: "11", debug_file: "/dev/null" });
    if (stopped) throw abortError();

    const canvas = document.createElement("canvas");
    for (const target of targets) {
      throwIfAborted(signal);
      if (stopped) throw abortError();
      let seen = "";
      let read = false;
      try {
        let video = videos.get(target.clip.assetId);
        if (!video) {
          const rec = await getAsset(target.clip.assetId);
          if (stopped) throw abortError();
          if (rec) {
            const url = URL.createObjectURL(rec.blob);
            urls.add(url);
            video = await loadVideo(url, abortController.signal);
            if (stopped) {
              releaseVideo(video);
              throw abortError();
            }
            videos.set(target.clip.assetId, video);
          }
        }
        if (video) {
          const ok = await seekFrame(video, target.sourceTime, SEEK_TIMEOUT_MS);
          if (stopped) throw abortError();
          if (ok && drawFrame(video, canvas)) {
            const plain = await worker.recognize(canvas);
            if (stopped) throw abortError();
            const bright = await worker.recognize(brightLettersCopy(canvas));
            if (stopped) throw abortError();
            seen = `${plain.data.text}\n${bright.data.text}`;
            read = true;
          }
        }
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") throw e;
        // A frame we cannot read just contributes no seen text.
      }
      if (read) frames.push({ heard: target.heard, seen });
      done++;
      onProgress?.(done, total);
    }

    if (frames.length < 3) return null;
    return hasCues ? judgeOnScreenText(frames) : judgeChangingSubtitles(frames);
  };

  try {
    return await Promise.race([run(), abortPromise, timeoutPromise]);
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    if (timedOut) return null;
    console.warn("scanForSubtitles failed", e);
    return null;
  } finally {
    await cleanup();
  }
}

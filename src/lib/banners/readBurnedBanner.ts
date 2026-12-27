import type { FracBox } from "@/lib/watermark/applyMark";
import { analyzeBannerFrame, frameMatchesBanner } from "@/lib/banners/bannerPixels";
import { seekFrame } from "@/lib/media/seekFrame";
import { withBase } from "@/lib/basePath";
import { createWorker, PSM } from "tesseract.js";

/** Result of reading a burned-in banner from a video. */
export interface BurnedBannerReading {
  text: string;
  confidence: number;
  boxColor: string | null;
  textColor: string;
  coverColor: string;
  bgSpread: number;
  isNoisyBg: boolean;
  hasBox: boolean;
  box: FracBox;
  innerBox: FracBox;
  start: number;
  end: number;
  sourceWidth: number;
  sourceHeight: number;
}

/** Load a muted video element and wait for metadata. */
function loadVideo(url: string, signal?: AbortSignal): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;

    let done = false;
    const cleanup = () => {
      done = true;
      clearTimeout(timer);
      video.removeEventListener("loadedmetadata", onLoaded);
      video.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
    };

    const onLoaded = () => {
      if (done) return;
      cleanup();
      resolve(video);
    };

    const onError = () => {
      if (done) return;
      cleanup();
      reject(new Error("Failed to load video"));
    };

    const onAbort = () => {
      if (done) return;
      cleanup();
      reject(new Error("Aborted"));
    };

    const timer = setTimeout(() => {
      if (done) return;
      cleanup();
      reject(new Error("Timeout loading video"));
    }, 20000);

    video.addEventListener("loadedmetadata", onLoaded);
    video.addEventListener("error", onError);
    signal?.addEventListener("abort", onAbort);
  });
}

/** Clean OCR text by collapsing blank lines and trimming each line. */
function cleanText(text: string): string {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .join("\n");
}

/** Read a burned-in banner from a video clip. */
export async function readBurnedBanner(opts: {
  videoUrl: string;
  clipTime: number;
  clipStart: number;
  clipEnd: number;
  box: FracBox;
  signal?: AbortSignal;
  onStage?: (label: string) => void;
}): Promise<BurnedBannerReading> {
  const video = await loadVideo(opts.videoUrl, opts.signal);
  try {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const maxSide = 720;
    const scale = Math.min(1, maxSide / Math.max(vw, vh));
    const fw = Math.max(2, Math.round(vw * scale));
    const fh = Math.max(2, Math.round(vh * scale));

    const anchorTime = Math.min(Math.max(opts.clipStart, opts.clipTime), opts.clipEnd - 0.02);

    const canvas = document.createElement("canvas");
    canvas.width = fw;
    canvas.height = fh;
    const ctx = canvas.getContext("2d")!;

    await seekFrame(video, anchorTime);
    ctx.drawImage(video, 0, 0, fw, fh);
    const sample = analyzeBannerFrame(ctx.getImageData(0, 0, fw, fh).data, fw, fh, opts.box);

    opts.onStage?.("Reading words…");

    const boxRect = {
      x: Math.round(opts.box.x * fw),
      y: Math.round(opts.box.y * fh),
      w: Math.round(opts.box.w * fw),
      h: Math.round(opts.box.h * fh),
    };
    const border = 24;
    const cropW = boxRect.w + border * 2;
    const cropH = boxRect.h + border * 2;
    const cropCanvas = document.createElement("canvas");
    cropCanvas.width = cropW * 2;
    cropCanvas.height = cropH * 2;
    const cropCtx = cropCanvas.getContext("2d")!;
    cropCtx.fillStyle = sample.boxColor ?? sample.coverColor;
    cropCtx.fillRect(0, 0, cropW * 2, cropH * 2);
    cropCtx.drawImage(canvas, boxRect.x, boxRect.y, boxRect.w, boxRect.h, border * 2, border * 2, boxRect.w * 2, boxRect.h * 2);

    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const worker = await createWorker("eng", 1, {
      workerPath: origin + withBase("/ocr/worker.min.js"),
      corePath: origin + withBase("/ocr"),
      langPath: origin + withBase("/ocr"),
      workerBlobURL: false,
      gzip: true,
    });
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });

    let bestText = "";
    let bestConf = 0;

    try {
      const res1 = await worker.recognize(cropCanvas);
      const text1 = cleanText(res1.data.text);
      if (res1.data.confidence > bestConf) {
        bestConf = res1.data.confidence;
        bestText = text1;
      }

      if (bestConf < 75 || bestText.length === 0) {
        const imgData = cropCtx.getImageData(0, 0, cropCanvas.width, cropCanvas.height);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const l = 255 - (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
          d[i] = l;
          d[i + 1] = l;
          d[i + 2] = l;
        }
        cropCtx.putImageData(imgData, 0, 0);
        const res2 = await worker.recognize(cropCanvas);
        const text2 = cleanText(res2.data.text);
        if (res2.data.confidence > bestConf) {
          bestConf = res2.data.confidence;
          bestText = text2;
        }
      }
    } finally {
      await worker.terminate();
    }

    opts.onStage?.("Checking timing…");

    const step = Math.max(0.5, (opts.clipEnd - opts.clipStart) / 90);
    let start = anchorTime;
    let end = anchorTime;

    async function checkMatch(t: number): Promise<boolean> {
      if (opts.signal?.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      await seekFrame(video, t);
      ctx.drawImage(video, 0, 0, fw, fh);
      const data = ctx.getImageData(0, 0, fw, fh).data;
      return frameMatchesBanner(data, fw, fh, opts.box, sample);
    }

    // Scan backward
    let lastMatch = anchorTime;
    let missTime: number | null = null;
    while (lastMatch > opts.clipStart) {
      const next = Math.max(opts.clipStart, lastMatch - step);
      if (!(await checkMatch(next))) {
        missTime = next;
        break;
      }
      lastMatch = next;
    }
    if (missTime !== null) {
      let lo = missTime;
      let hi = lastMatch;
      for (let i = 0; i < 5; i++) {
        const mid = (lo + hi) / 2;
        if (await checkMatch(mid)) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      start = hi;
    } else {
      start = opts.clipStart;
    }

    // Scan forward
    const maxEnd = Math.max(opts.clipStart, opts.clipEnd - 0.02);
    lastMatch = anchorTime;
    let missFwd: number | null = null;
    while (lastMatch < maxEnd) {
      const next = Math.min(maxEnd, lastMatch + step);
      if (!(await checkMatch(next))) {
        missFwd = next;
        break;
      }
      lastMatch = next;
    }
    if (missFwd !== null) {
      let lo = lastMatch;
      let hi = missFwd;
      for (let i = 0; i < 5; i++) {
        const mid = (lo + hi) / 2;
        if (await checkMatch(mid)) {
          lo = mid;
        } else {
          hi = mid;
        }
      }
      end = lo;
    } else {
      end = opts.clipEnd;
    }

    start = Math.max(opts.clipStart, start);
    end = Math.min(opts.clipEnd, end);
    if (end - start < 0.25) {
      end = Math.min(opts.clipEnd, start + 3);
    }

    return {
      text: bestText,
      confidence: bestConf,
      boxColor: sample.boxColor,
      textColor: sample.textColor,
      coverColor: sample.coverColor,
      bgSpread: sample.bgSpread,
      isNoisyBg: sample.isNoisyBg,
      hasBox: sample.hasBox,
      box: opts.box,
      innerBox: sample.innerBox,
      start,
      end,
      sourceWidth: vw,
      sourceHeight: vh,
    };
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}

/**
 * Makes a cleaned copy of a clip's video with a fixed watermark filled in,
 * using the desktop app's ffmpeg, and stores the copy as a new asset.
 * The caller is responsible for swapping the clip over in the editor/project.
 */
import type { Clip } from "@/lib/models/project";
import { getAsset, putAsset, getPeaks, putPeaks, putThumbs } from "@/lib/storage/db";
import { generateFilmstrip } from "@/lib/media/thumbnails";
import { openNativeFfmpeg } from "@/lib/ffmpeg/nativeFfmpeg";
import { uid } from "@/lib/utils/id";
import { findMark, fullMask, regionFor, type MarkBox } from "@/lib/watermark/findMark";
import { fillArgs, grayArgs, pgmFile, readFps, timeFromLog } from "@/lib/watermark/markSteps";

export interface RemoveMarkResult {
  assetId: string;
  blob: Blob;
  /** false: the letters' shape was not found, so the whole box was filled */
  found: boolean;
}

export async function removeMark(
  clip: Clip,
  projectId: string,
  box: MarkBox,
  onProgress: (message: string, progress: number | null) => void,
  signal?: AbortSignal
): Promise<RemoveMarkResult> {
  const region = regionFor(box, clip.width, clip.height);
  if (!region) {
    throw new Error("Draw a bigger box around the watermark.");
  }

  const asset = await getAsset(clip.assetId);
  if (!asset || asset.offline || asset.blob.size === 0) {
    throw new Error("The video file is missing.");
  }

  const ff = await openNativeFfmpeg();
  if (!ff) {
    throw new Error("Removing a watermark needs the desktop app with ffmpeg.");
  }

  const stopIfAsked = () => {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
  };

  if (signal) {
    signal.addEventListener(
      "abort",
      () => {
        ff.terminate();
      },
      { once: true }
    );
  }

  let mark: { mask: Uint8Array; found: boolean; pixels: number };
  let blob: Blob;

  try {
    onProgress("Copying the video", null);
    await ff.mount(null, { blobs: [{ name: "src.mp4", data: asset.blob }] }, "in");
    stopIfAsked();

    onProgress("Finding the watermark", null);
    const fps = readFps(clip.duration, region);
    const grayCode = await ff.exec(grayArgs("in/src.mp4", region, fps, "gray.raw"));
    stopIfAsked();
    if (grayCode !== 0) {
      throw new Error("This video could not be read.");
    }
    const grayRaw = await ff.readFile("gray.raw");
    stopIfAsked();
    if (typeof grayRaw === "string" || grayRaw.length < region.w * region.h) {
      throw new Error("This video could not be read.");
    }
    const gray = grayRaw as Uint8Array;
    mark = findMark(gray, region.w, region.h, region.inner);
    await ff.writeFile(
      "mask.pgm",
      pgmFile(fullMask(mark.mask, region, clip.width, clip.height), clip.width, clip.height)
    );
    stopIfAsked();

    onProgress("Removing the watermark", 0);
    const logListener = (e: { type: string; message: string }) => {
      const t = timeFromLog(e.message);
      if (t !== null && clip.duration > 0) {
        onProgress("Removing the watermark", Math.min(1, t / clip.duration));
      }
    };
    ff.on("log", logListener);
    let fillCode = await ff.exec(fillArgs("in/src.mp4", "mask.pgm", "out.mp4", "copy"));
    if (fillCode !== 0 && !signal?.aborted) {
      fillCode = await ff.exec(fillArgs("in/src.mp4", "mask.pgm", "out.mp4", "aac"));
    }
    ff.off("log", logListener);
    stopIfAsked();
    if (fillCode !== 0) {
      throw new Error("The watermark could not be removed from this video.");
    }

    const bytes = await ff.readFile("out.mp4");
    stopIfAsked();
    if (typeof bytes === "string" || bytes.length === 0) {
      throw new Error("The watermark could not be removed from this video.");
    }
    blob = new Blob([bytes as BlobPart], { type: "video/mp4" });
  } catch (e) {
    // Stop ends the running command, which then throws its own error: report it as a stop.
    stopIfAsked();
    throw e;
  } finally {
    ff.terminate();
  }

  onProgress("Saving", null);
  const id = uid("asset");
  await putAsset({
    id,
    projectId,
    name: `${clip.name} (no watermark).mp4`,
    type: "video/mp4",
    size: blob.size,
    blob,
    createdAt: Date.now(),
  });

  try {
    await putThumbs(await generateFilmstrip(id, blob, clip.duration));
  } catch {
    // ignore
  }

  try {
    const peaks = await getPeaks(clip.assetId);
    if (peaks) {
      await putPeaks({ ...peaks, assetId: id });
    }
  } catch {
    // ignore
  }

  return { assetId: id, blob, found: mark.found };
}

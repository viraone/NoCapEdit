import { seekFrame } from "@/lib/media/seekFrame";

/** How long the browser gets to fire "loadedmetadata" before we give up. */
const METADATA_TIMEOUT_MS = 8000;

/**
 * Captures the uncropped source picture at `time` seconds of the video at
 * `url`, scaled so its longer side is `longSide`, as a JPEG data URL.
 * Returns null on any failure.
 */
export async function grabSourceFrame(url: string, time: number, longSide = 640): Promise<string | null> {
  const video = document.createElement("video");
  try {
    video.muted = true;
    video.preload = "auto";
    video.playsInline = true;
    video.controls = false;

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        video.onloadedmetadata = null;
        video.onerror = null;
        reject(new Error("The browser took too long to open the video"));
      }, METADATA_TIMEOUT_MS);
      video.onloadedmetadata = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(new Error("Could not load video"));
      };
      video.src = url;
    });

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!(vw > 0) || !(vh > 0)) return null;

    let t = time;
    if (Number.isFinite(video.duration)) {
      t = Math.min(Math.max(0, t), video.duration - 0.05);
    }

    await seekFrame(video, t, 4000);

    const scale = longSide / Math.max(vw, vh);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(vw * scale));
    canvas.height = Math.max(1, Math.round(vh * scale));
    canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);

    return canvas.toDataURL("image/jpeg", 0.8);
  } catch {
    return null;
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}

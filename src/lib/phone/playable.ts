// Guards against files that are not real videos (e.g. a text file renamed to .mp4) being sent to
// the phone: it loads the blob's metadata in a throwaway <video> element and only reports true
// when the element actually decodes a frame with a positive width.
export function opensAsVideo(
  video: Blob,
  make: () => HTMLVideoElement = () => document.createElement("video"),
  timeoutMs = 20000,
): Promise<boolean> {
  return new Promise((resolve) => {
    const el = make();
    const url = URL.createObjectURL(video);
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      el.onloadedmetadata = null;
      el.onerror = null;
      el.removeAttribute("src");
      el.load();
      URL.revokeObjectURL(url);
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    el.preload = "metadata";
    el.muted = true;
    el.onloadedmetadata = () => finish(el.videoWidth > 0);
    el.onerror = () => finish(false);
    el.src = url;
  });
}

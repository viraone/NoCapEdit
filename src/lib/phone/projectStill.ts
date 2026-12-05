// "Use this project" in the Post / Reel window: a feed post is a still picture, so one frame is taken from the
// video of the open project (titles, crop and colour as exported), at the moment the playhead is on.
import type { VideoProject } from "@/lib/models/project";
import { exportFits } from "@/lib/phone/exportFits";
import { useEditor } from "@/store/editorStore";

export interface Still {
  file: File;
  /** False once the project has been edited, or another one opened, since the picture was taken. */
  stillFits: () => boolean;
}

export const CHANGED = "The project changed since this window opened. Close it, press Post / Reel again, then Use this project.";

/** The moment to take: the playhead, kept just inside the video so there is a frame to draw. */
export function stillTime(playhead: number, duration: number): number {
  if (!Number.isFinite(playhead) || !Number.isFinite(duration)) return 0;
  return Math.min(Math.max(playhead, 0), Math.max(duration - 0.05, 0));
}

const label = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

function once(video: HTMLVideoElement, event: string, start: () => void) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The picture could not be taken from the video.")), 20_000);
    video.addEventListener(event, () => { clearTimeout(timer); resolve(); }, { once: true });
    video.addEventListener("error", () => { clearTimeout(timer); reject(new Error("The picture could not be taken from the video.")); }, { once: true });
    start();
  });
}

/** `video` is the export of `project`, as it was when the window opened. */
export async function takeStill(video: Blob, project: VideoProject): Promise<Still> {
  const stillFits = () => exportFits({ project }, useEditor.getState().project);
  if (!stillFits()) throw new Error(CHANGED);
  const playhead = useEditor.getState().currentTime;
  const url = URL.createObjectURL(video);
  const el = document.createElement("video");
  el.muted = true;
  el.preload = "auto";
  try {
    await once(el, "loadeddata", () => void (el.src = url));
    const at = stillTime(playhead, el.duration);
    if (at > 0) await once(el, "seeked", () => void (el.currentTime = at));
    const canvas = document.createElement("canvas");
    canvas.width = el.videoWidth;
    canvas.height = el.videoHeight;
    canvas.getContext("2d")?.drawImage(el, 0, 0);
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!png) throw new Error("The picture could not be taken from the video.");
    return { file: new File([png], `This project, at ${label(at)}`, { type: "image/png" }), stillFits };
  } finally {
    el.removeAttribute("src");
    el.load();
    URL.revokeObjectURL(url);
  }
}
